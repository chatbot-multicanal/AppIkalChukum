import { db } from "@/lib/db";
import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { notifyOrderWhatsAppEvent } from "@/lib/whatsappNotifications";

// PATCH /api/cotizaciones/[id] - Actualizar estado de una cotización
export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const { status } = await request.json(); // APPROVED, SENT, REJECTED

    // Validar autorización a nivel backend (Solo ADMIN puede aprobar cotizaciones)
    if (status === "APPROVED") {
      const cookieStore = await cookies();
      const userRole = cookieStore.get("user_role")?.value;

      if (userRole !== "ADMIN") {
        return NextResponse.json(
          { error: "No autorizado. Solo el Administrador puede aprobar cotizaciones." },
          { status: 403 }
        );
      }
    }

    const quote = await db.quote.findUnique({
      where: { id },
      include: {
        client: true,
        warehouse: true,
        items: {
          include: { product: true }
        }
      }
    });

    if (!quote) {
      return NextResponse.json({ error: "Cotización no encontrada" }, { status: 404 });
    }

    // Si pasa a APPROVED, realizar un warning check del stock disponible de componentes físicos
    let stockWarning = null;
    if (status === "APPROVED" && quote.warehouseId) {
      const warnings: string[] = [];
      const requiredQuantities: Record<string, { qty: number; name: string }> = {};

      for (const item of quote.items) {
        const sku = item.product.sku;
        if (sku.startsWith("KIT-")) {
          const sacoSku = sku.replace("KIT-", "SACO-");
          const bidonSku = "BIDON-RES-001";

          requiredQuantities[sacoSku] = {
            qty: (requiredQuantities[sacoSku]?.qty || 0) + item.quantity * 3,
            name: item.product.name.replace("Kit", "Saco")
          };
          requiredQuantities[bidonSku] = {
            qty: (requiredQuantities[bidonSku]?.qty || 0) + item.quantity * 1,
            name: "Bidón Resina"
          };
        } else {
          requiredQuantities[sku] = {
            qty: (requiredQuantities[sku]?.qty || 0) + item.quantity,
            name: item.product.name
          };
        }
      }

      for (const [sku, req] of Object.entries(requiredQuantities)) {
        const product = await db.product.findUnique({
          where: { sku }
        });

        if (!product) {
          warnings.push(`El componente con SKU "${sku}" no existe en el catálogo`);
          continue;
        }

        const inventory = await db.inventory.findUnique({
          where: {
            warehouseId_productId: {
              warehouseId: quote.warehouseId,
              productId: product.id
            }
          }
        });

        const stockAvailable = inventory ? inventory.quantity : 0;

        if (stockAvailable < req.qty) {
          const unitLabel = sku.startsWith("BIDON-") ? "bidones" : "sacos";
          warnings.push(
            `El componente "${req.name}" tiene stock insuficiente (${stockAvailable} ${unitLabel} de ${req.qty} requeridos)`
          );
        }
      }

      if (warnings.length > 0) {
        stockWarning = warnings.join(". ");
      }
    }

    // Actualizar estado de la cotización
    const updatedQuote = await db.quote.update({
      where: { id },
      data: { status }
    });

    // Registrar auditoría
    await db.auditLog.create({
      data: {
        entity: "Quote",
        entityId: id,
        action: "UPDATE",
        details: JSON.stringify({ message: `Estado actualizado a ${status}`, stockWarning })
      }
    });

    // Si la cotización pasa a APPROVED, notificar por WhatsApp al grupo de Miami, Winer y Socios
    if (status === "APPROVED") {
      const itemsSummary = quote.items
        .map((i) => `${i.quantity}x ${i.product.name}`)
        .join(", ");
      const clientAddressParts = [
        quote.client?.address,
        quote.client?.city,
        quote.client?.state,
        quote.client?.zip ? `CP ${quote.client.zip}` : null,
        quote.client?.country,
      ].filter(Boolean);

      await notifyOrderWhatsAppEvent("QUOTE_APPROVED", {
        quoteNumber: quote.quoteNumber,
        clientName: quote.client?.name || "Cliente",
        clientPhone: quote.client?.phone || null,
        clientAddress: clientAddressParts.length > 0 ? clientAddressParts.join(", ") : null,
        warehouseName: quote.warehouse?.name || (quote.currency === "USD" ? "Bodega Miami" : "Bodega Mérida"),
        deliveryMethod: quote.deliveryMethod,
        total: quote.total,
        currency: quote.currency,
        itemsSummary,
      }).catch((err) => {
        console.error("Error enviando aviso WhatsApp QUOTE_APPROVED:", err);
      });
    }

    // Si la cotización pasa a APPROVED o SENT y el cliente tiene teléfono, enviar el PDF por WhatsApp vía ManyChat
    if ((status === "APPROVED" || status === "SENT") && quote.client?.phone) {
      import("@/lib/manychat").then((mc) => {
        mc.sendManychatQuotePdf(quote.client.phone!, id).catch((err) => {
          console.error("Error al enviar cotización PDF por ManyChat en segundo plano:", err);
        });
      });
    }

    return NextResponse.json({ 
      success: true, 
      quote: updatedQuote, 
      warning: stockWarning // Retorna el warning si aplica
    });
  } catch (error: any) {
    console.error("Error en PATCH /api/cotizaciones/[id]:", error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

// GET /api/cotizaciones/[id] - Obtener detalles de una cotización
export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const quote = await db.quote.findUnique({
      where: { id },
      include: {
        client: true,
        warehouse: true,
        items: {
          include: { product: true }
        }
      }
    });

    if (!quote) {
      return NextResponse.json({ error: "Cotización no encontrada" }, { status: 404 });
    }

    return NextResponse.json(quote);
  } catch (error: any) {
    console.error("Error en GET /api/cotizaciones/[id]:", error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

// PUT /api/cotizaciones/[id] - Actualizar una cotización por completo
export async function PUT(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const data = await request.json();
    const { clientId, warehouseId, currency, exchangeRate, items, shippingCost: shipCost, deliveryMethod, discount: discVal, notes, shippingCarrier, shippingDuration, shippingQuoteStatus, shippingOptions } = data;

    if (!items || items.length === 0) {
      return NextResponse.json({ error: "Una cotización debe tener al menos 1 producto" }, { status: 400 });
    }

    const [existingQuote, client, warehouse] = await Promise.all([
      db.quote.findUnique({ where: { id } }),
      db.client.findUnique({ where: { id: clientId } }),
      db.warehouse.findUnique({ where: { id: warehouseId } }),
    ]);

    if (!existingQuote) {
      return NextResponse.json({ error: "Cotización no encontrada" }, { status: 404 });
    }

    if (!client || !warehouse) {
      return NextResponse.json({ error: "Cliente o Bodega no encontrados" }, { status: 400 });
    }

    // 1. Calcular montos
    let subtotal = 0;
    const quoteItemsData: { productId: string; quantity: number; unitPrice: number; total: number; }[] = [];
    const itemLabels: string[] = [];

    for (const item of items) {
      const product = await db.product.findUnique({ where: { id: item.productId } });
      if (!product) {
        return NextResponse.json({ error: `Producto con ID ${item.productId} no encontrado` }, { status: 400 });
      }
      
      const itemTotal = item.quantity * item.unitPrice;
      subtotal += itemTotal;

      quoteItemsData.push({
        productId: item.productId,
        quantity: item.quantity,
        unitPrice: item.unitPrice,
        total: itemTotal
      });
      itemLabels.push(`${item.quantity}x ${product.name}`);
    }

    const discount = parseFloat(discVal || 0) || 0;
    const shippingCost = deliveryMethod === "RECOLECTA" ? 0 : (parseFloat(shipCost || 0) || 0);

    const isUsdWarehouse = warehouse.country === "Estados Unidos" || warehouse.name.toLowerCase().includes("miami");
    let tax = 0;
    let total = 0;

    if (isUsdWarehouse) {
      const amountBeforeDiscount = subtotal + shippingCost;
      tax = 0;
      total = Math.max(0, amountBeforeDiscount - discount);
    } else {
      const baseSubtotal = Math.max(0, subtotal - discount) + shippingCost;
      tax = baseSubtotal * 0.16;
      total = baseSubtotal + tax;
    }

    // 2. Actualizar en una transacción (borrar ítems antiguos y crear nuevos)
    const updatedQuote = await db.$transaction(async (tx) => {
      // Borrar items antiguos
      await tx.quoteItem.deleteMany({
        where: { quoteId: id }
      });

      // Actualizar cotización e insertar nuevos ítems
      return await tx.quote.update({
        where: { id },
        data: {
          clientId,
          warehouseId,
          currency,
          exchangeRate: exchangeRate || 1.0,
          subtotal,
          shippingCost,
          discount,
          tax,
          total,
          deliveryMethod: deliveryMethod || "ENVIO",
          notes: notes || null,
          shippingCarrier: shippingCarrier || null,
          shippingDuration: shippingDuration || null,
          shippingQuoteStatus: shippingQuoteStatus || "NONE",
          shippingOptions: shippingOptions || null,
          items: {
            create: quoteItemsData
          }
        },
        include: {
          items: true
        }
      });
    });

    // Registrar auditoría
    await db.auditLog.create({
      data: {
        entity: "Quote",
        entityId: id,
        action: "UPDATE",
        details: JSON.stringify({ message: "Cotización editada y actualizada" })
      }
    });

    // Si acaba de cotizarse el flete o si se acaba de marcar como flete pendiente para bodega, notificar por WhatsApp
    const prevWasPendingWithoutFreight =
      existingQuote.shippingQuoteStatus === "PENDING_MIAMI" &&
      (existingQuote.shippingCost || 0) === 0;
    const nowHasFreightQuoted =
      shippingQuoteStatus === "QUOTED" ||
      (shippingQuoteStatus === "PENDING_MIAMI" && shippingCost > 0);
    const nowBecamePendingFreight =
      existingQuote.shippingQuoteStatus !== "PENDING_MIAMI" &&
      shippingQuoteStatus === "PENDING_MIAMI" &&
      shippingCost === 0;

    if (prevWasPendingWithoutFreight && nowHasFreightQuoted) {
      await notifyOrderWhatsAppEvent("FREIGHT_QUOTED", {
        quoteNumber: updatedQuote.quoteNumber,
        clientName: client.name,
        clientPhone: client.phone || null,
        warehouseName: warehouse.name,
        deliveryMethod: deliveryMethod || "ENVIO",
        shippingQuoteStatus: shippingQuoteStatus || "QUOTED",
        shippingCost,
        shippingOptions: shippingOptions || null,
        total,
        currency,
        itemsSummary: itemLabels.join(", "),
      }).catch((err) => {
        console.error("Error enviando aviso WhatsApp FREIGHT_QUOTED:", err);
      });
    } else if (nowBecamePendingFreight) {
      const clientAddressParts = [
        client.address,
        client.city,
        client.state,
        client.zip ? `CP ${client.zip}` : null,
        client.country,
      ].filter(Boolean);
      await notifyOrderWhatsAppEvent("NEW_QUOTE", {
        quoteNumber: updatedQuote.quoteNumber,
        clientName: client.name,
        clientPhone: client.phone || null,
        clientAddress: clientAddressParts.length > 0 ? clientAddressParts.join(", ") : null,
        warehouseName: warehouse.name,
        deliveryMethod: deliveryMethod || "ENVIO",
        shippingQuoteStatus: "PENDING_MIAMI",
        shippingCost: 0,
        total,
        currency,
        itemsSummary: itemLabels.join(", "),
      }).catch((err) => {
        console.error("Error enviando aviso WhatsApp NEW_QUOTE (edición):", err);
      });
    }

    return NextResponse.json({ success: true, quote: updatedQuote });
  } catch (error: any) {
    console.error("Error en PUT /api/cotizaciones/[id]:", error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

