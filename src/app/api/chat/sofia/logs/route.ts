import { db } from "@/lib/db";
import { NextResponse } from "next/server";
import {
  ensureCloudWhatsAppEngine,
  resetCloudWhatsAppSession,
  requestCloudPairingCode,
} from "@/lib/whatsappCloudEngine";
import {
  getPausedChats,
  togglePausedChat,
  getWaNotificationConfig,
  saveWaNotificationConfig,
  enqueueWhatsAppMessages,
} from "@/lib/whatsappNotifications";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    // 1. Obtener los últimos 150 logs de Sofía en la base de datos
    const rawLogs = await db.auditLog.findMany({
      where: {
        entity: { in: ["SofiaChat", "SofiaWhatsApp"] },
      },
      orderBy: { createdAt: "desc" },
      take: 150,
    });

    // 2. Obtener clientes para enriquecer nombres por teléfono
    const clients = await db.client.findMany({
      where: { active: true },
      select: { id: true, name: true, phone: true, city: true, country: true, email: true },
    });

    const clientByPhone = new Map<string, typeof clients[0]>();
    for (const c of clients) {
      if (c.phone) {
        const clean = c.phone.replace(/\D/g, "");
        if (clean) {
          clientByPhone.set(clean, c);
          if (clean.length >= 10) {
            clientByPhone.set(clean.slice(-10), c);
          }
        }
      }
    }

    // 3. Reconstruir conversaciones en vivo y lista de logs para terminal
    const conversationsMap = new Map<
      string,
      {
        contactKey: string;
        phone: string;
        clientName: string | null;
        city: string | null;
        country: string | null;
        lastMessage: string;
        lastAt: string;
        messages: Array<{
          id: string;
          role: "user" | "assistant";
          content: string;
          createdAt: string;
        }>;
      }
    >();

    const formattedLogs: Array<{
      id: string;
      createdAt: string;
      type: "INFO" | "SUCCESS" | "ERROR" | "WA";
      phone: string;
      summary: string;
      userMessage?: string;
      botReply?: string;
    }> = [];

    // Procesar de más antiguo a más reciente para armar el hilo de mensajes en orden
    const chronological = [...rawLogs].reverse();

    for (const log of chronological) {
      try {
        const parsed = JSON.parse(log.details || "{}");
        const rawPhone =
          parsed.request?.phone ||
          parsed.body?.phone ||
          parsed.phone ||
          parsed.request?.contactId ||
          "Desconocido";
        const cleanDigits = String(rawPhone).replace(/\D/g, "");
        const matchedClient =
          clientByPhone.get(cleanDigits) ||
          (cleanDigits.length >= 10 ? clientByPhone.get(cleanDigits.slice(-10)) : undefined);

        const userMsg = parsed.request?.message || parsed.body?.message || "";
        const botReply = parsed.reply || "";

        if (log.action === "ERROR") {
          formattedLogs.push({
            id: log.id,
            createdAt: log.createdAt.toISOString(),
            type: "ERROR",
            phone: String(rawPhone),
            summary: `❌ Error (${log.entityId}): ${parsed.error || JSON.stringify(parsed.errorData || {})}`,
            userMessage: userMsg,
          });
          continue;
        }

        if (log.entity === "SofiaWhatsApp") {
          formattedLogs.push({
            id: log.id,
            createdAt: log.createdAt.toISOString(),
            type: "WA",
            phone: String(rawPhone),
            summary: parsed.message || log.entityId,
          });
          continue;
        }

        if (userMsg || botReply) {
          // Omitir pruebas antiguas de ManyChat donde el teléfono era literal "{{phone}}"
          if (String(rawPhone).trim() === "{{phone}}") {
            continue;
          }
          const contactKey = cleanDigits || String(rawPhone);
          if (!conversationsMap.has(contactKey)) {
            conversationsMap.set(contactKey, {
              contactKey,
              phone: String(rawPhone),
              clientName: matchedClient?.name || null,
              city: matchedClient?.city || null,
              country: matchedClient?.country || null,
              lastMessage: botReply || userMsg,
              lastAt: log.createdAt.toISOString(),
              messages: [],
            });
          }

          const conv = conversationsMap.get(contactKey)!;
          if (matchedClient && !conv.clientName) {
            conv.clientName = matchedClient.name;
            conv.city = matchedClient.city;
            conv.country = matchedClient.country;
          }

          if (userMsg) {
            conv.messages.push({
              id: `${log.id}-u`,
              role: "user",
              content: userMsg,
              createdAt: log.createdAt.toISOString(),
            });
          }
          if (botReply) {
            conv.messages.push({
              id: `${log.id}-a`,
              role: "assistant",
              content: botReply,
              createdAt: log.createdAt.toISOString(),
            });
          }
          conv.lastMessage = botReply || userMsg;
          conv.lastAt = log.createdAt.toISOString();

          formattedLogs.push({
            id: log.id,
            createdAt: log.createdAt.toISOString(),
            type: "SUCCESS",
            phone: matchedClient ? `${matchedClient.name} (${rawPhone})` : String(rawPhone),
            summary: `📩 "${userMsg.slice(0, 65)}" ➔ 🤖 "${botReply.replace(/\n/g, " ").slice(0, 75)}..."`,
            userMessage: userMsg,
            botReply: botReply,
          });
        }
      } catch {
        // Ignorar JSON malformado
      }
    }

    // Ordenar conversaciones por actividad más reciente y marcar cuáles están en pausa
    const [pausedChats, notificationConfig, rawAlertLogs] = await Promise.all([
      getPausedChats(),
      getWaNotificationConfig(),
      db.auditLog.findMany({
        where: { entity: "SofiaOrderAlert" },
        orderBy: { createdAt: "desc" },
        take: 50,
      }),
    ]);

    const orderAlerts = rawAlertLogs.map((row) => {
      let parsed: any = {};
      try {
        parsed = JSON.parse(row.details || "{}");
      } catch {}
      return {
        id: row.id,
        createdAt: row.createdAt.toISOString(),
        eventType: parsed.eventType || row.action,
        quoteNumber: parsed.quoteNumber || row.entityId,
        clientName: parsed.clientName || "Cliente",
        clientPhone: parsed.clientPhone || null,
        warehouseName: parsed.warehouseName || "Bodega",
        deliveryMethod: parsed.deliveryMethod || null,
        scheduledFormatted: parsed.scheduledFormatted || null,
        itemsSummary: parsed.itemsSummary || null,
        clientMessage: parsed.clientMessage || null,
        teamMessage: parsed.teamMessage || null,
        recipients: Array.isArray(parsed.recipients) ? parsed.recipients : [],
      };
    });

    const conversations = Array.from(conversationsMap.values())
      .map((conv) => {
        const clean = conv.contactKey.replace(/\D/g, "");
        const isPaused = pausedChats.some(
          (p) =>
            p === clean ||
            (p.length >= 10 && clean.length >= 10 && p.slice(-10) === clean.slice(-10))
        );
        return { ...conv, isPaused };
      })
      .sort((a, b) => new Date(b.lastAt).getTime() - new Date(a.lastAt).getTime());

    // 4. Asegurar que el motor WhatsApp en la nube esté activo y obtener su estado en tiempo real
    let waStatus: any = {
      connected: false,
      qr: null,
      lastConnected: null,
      serviceLogs: [],
      updatedAt: null,
      groups: [],
    };

    try {
      waStatus = await ensureCloudWhatsAppEngine(5500);
    } catch {
      try {
        const waSetting = await db.systemSetting.findUnique({
          where: { key: "WA_BOT_STATUS" },
        });
        if (waSetting?.value) {
          waStatus = JSON.parse(waSetting.value);
        }
      } catch {}
    }

    return NextResponse.json({
      success: true,
      conversations,
      pausedChats,
      notificationConfig,
      orderAlerts,
      logs: formattedLogs.reverse(),
      waStatus,
    });
  } catch (error: any) {
    console.error("Error en GET /api/chat/sofia/logs:", error);
    return NextResponse.json(
      { error: "Error al obtener conversaciones y logs de Sofía" },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json();

    // Si la interfaz solicita pausar o reactivar Sofía IA en un chat específico
    if (body.action === "TOGGLE_PAUSE_CHAT") {
      const phone = String(body.phone || "").trim();
      if (!phone) {
        return NextResponse.json({ error: "Teléfono requerido" }, { status: 400 });
      }
      const { pausedChats, isPaused } = await togglePausedChat(phone, body.pause);
      return NextResponse.json({
        success: true,
        pausedChats,
        isPaused,
      });
    }

    // Si un operador humano envía un mensaje directo desde el panel cuando el chat está en pausa
    if (body.action === "SEND_MANUAL_MESSAGE") {
      const phone = String(body.phone || "").replace(/\D/g, "");
      const text = String(body.message || "").trim();
      if (!phone || !text) {
        return NextResponse.json({ error: "Teléfono y mensaje son requeridos" }, { status: 400 });
      }

      await enqueueWhatsAppMessages([{ target: phone, text }]);
      await db.auditLog.create({
        data: {
          entity: "SofiaChat",
          entityId: "ManualReply",
          action: "LOG",
          details: JSON.stringify({
            request: { message: "", phone, contactId: phone },
            reply: `👨‍💼 [Atención Directa]: ${text}`,
          }),
        },
      });

      return NextResponse.json({
        success: true,
        message: "Mensaje enviado directamente al WhatsApp del cliente",
      });
    }

    // Guardar configuración de notificaciones de pedidos (Winer, Grupo Miami, Socios)
    if (body.action === "SAVE_NOTIFICATION_CONFIG") {
      const updated = await saveWaNotificationConfig(body.config || {});
      return NextResponse.json({
        success: true,
        notificationConfig: updated,
      });
    }

    // Probar envío de notificación de WhatsApp a un destino
    if (body.action === "TEST_NOTIFICATION") {
      const target = String(body.target || "").trim();
      const label = String(body.label || "Prueba").trim();
      if (!target) {
        return NextResponse.json({ error: "Ingresa un número o grupo para probar" }, { status: 400 });
      }
      await enqueueWhatsAppMessages([
        {
          target,
          text: `🔔 *PRUEBA DE NOTIFICACIÓN • IKAL CHUKUM*\n\nEste es un mensaje de prueba para confirmar que los avisos automáticos de pedidos (${label}) están activos y conectados con Sofía IA. ✅`,
        },
      ]);
      return NextResponse.json({
        success: true,
        message: "Mensaje de prueba encolado para envío inmediato por WhatsApp",
      });
    }

    // Si la interfaz solicita resetear el QR de WhatsApp
    if (body.action === "REQUEST_RESET") {
      try {
        const existing = await db.systemSetting.findUnique({ where: { key: "WA_BOT_STATUS" } });
        if (existing?.value) {
          const parsed = JSON.parse(existing.value);
          const ageMs = parsed.updatedAt ? Date.now() - new Date(parsed.updatedAt).getTime() : 999999;
          if (parsed.mode === "local" && ageMs < 45000) {
            parsed.pendingReset = true;
            parsed.connected = false;
            parsed.qr = null;
            parsed.pairingCode = null;
            parsed.pendingPairPhone = null;
            await db.systemSetting.update({
              where: { key: "WA_BOT_STATUS" },
              data: { value: JSON.stringify(parsed) },
            });
            // Esperar brevemente a que el motor local regenere el QR
            for (let i = 0; i < 6; i++) {
              await new Promise((r) => setTimeout(r, 1000));
              const check = await db.systemSetting.findUnique({ where: { key: "WA_BOT_STATUS" } });
              if (check?.value) {
                const updated = JSON.parse(check.value);
                if (!updated.pendingReset && updated.qr) {
                  return NextResponse.json({
                    success: true,
                    message: "Nuevo código QR generado",
                    waStatus: updated,
                  });
                }
              }
            }
            const latest = await db.systemSetting.findUnique({ where: { key: "WA_BOT_STATUS" } });
            return NextResponse.json({
              success: true,
              message: "Reinicio enviado al bot local. En unos segundos aparecerá el nuevo QR.",
              waStatus: latest?.value ? JSON.parse(latest.value) : parsed,
            });
          }
        }
      } catch {}

      const waStatus = await resetCloudWhatsAppSession();
      return NextResponse.json({
        success: true,
        message: "Nuevo código QR generado desde el servidor en la nube",
        waStatus,
      });
    }

    // Si el usuario solicita un código de vinculación de 8 dígitos desde su celular
    if (body.action === "REQUEST_PAIRING_CODE") {
      const rawPhone = String(body.phone || "").replace(/\D/g, "");
      if (!rawPhone || rawPhone.length < 10) {
        return NextResponse.json(
          { error: "Ingresa un número válido con código de país (ej. 529991234567 o 13051234567)" },
          { status: 400 }
        );
      }

      // Si el motor local está activo, delegarle la generación del código de 8 dígitos para evitar conflictos
      try {
        const existing = await db.systemSetting.findUnique({ where: { key: "WA_BOT_STATUS" } });
        if (existing?.value) {
          const parsed = JSON.parse(existing.value);
          const ageMs = parsed.updatedAt ? Date.now() - new Date(parsed.updatedAt).getTime() : 999999;
          if (parsed.mode === "local" && ageMs < 45000) {
            parsed.pendingPairPhone = rawPhone;
            parsed.pairingCode = null;
            await db.systemSetting.update({
              where: { key: "WA_BOT_STATUS" },
              data: { value: JSON.stringify(parsed) },
            });

            // Esperar hasta 7 segundos a que el servicio local responda con el código de 8 dígitos
            for (let i = 0; i < 7; i++) {
              await new Promise((r) => setTimeout(r, 1000));
              const check = await db.systemSetting.findUnique({ where: { key: "WA_BOT_STATUS" } });
              if (check?.value) {
                const updated = JSON.parse(check.value);
                if (updated.pairingCode) {
                  return NextResponse.json({
                    success: true,
                    pairingCode: updated.pairingCode,
                    waStatus: updated,
                    message: "Código de 8 dígitos generado con éxito",
                  });
                }
              }
            }

            return NextResponse.json(
              { error: "El bot está preparando la conexión de WhatsApp, intenta tocar el botón de nuevo en 3 segundos." },
              { status: 503 }
            );
          }
        }
      } catch {}

      const { pairingCode, waStatus } = await requestCloudPairingCode(rawPhone);
      return NextResponse.json({
        success: true,
        pairingCode,
        waStatus,
        message: "Código de 8 dígitos generado desde el servidor",
      });
    }

    // Si el servicio de WhatsApp reporta su estado en vivo (heartbeat)
    if (body.action === "HEARTBEAT") {
      const existing = await db.systemSetting.findUnique({
        where: { key: "WA_BOT_STATUS" },
      });
      let current = existing?.value ? JSON.parse(existing.value) : {};
      const shouldReset = Boolean(current.pendingReset);

      const newStatus = {
        connected: Boolean(body.connected),
        qr: body.qr || null,
        lastConnected: body.lastConnected || current.lastConnected || null,
        serviceLogs: Array.isArray(body.serviceLogs) ? body.serviceLogs.slice(-80) : [],
        updatedAt: new Date().toISOString(),
        pendingReset: false,
      };

      await db.systemSetting.upsert({
        where: { key: "WA_BOT_STATUS" },
        update: { value: JSON.stringify(newStatus) },
        create: { key: "WA_BOT_STATUS", value: JSON.stringify(newStatus) },
      });

      return NextResponse.json({
        success: true,
        shouldReset,
      });
    }

    return NextResponse.json({ error: "Acción no reconocida" }, { status: 400 });
  } catch (error: any) {
    console.error("Error en POST /api/chat/sofia/logs:", error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
