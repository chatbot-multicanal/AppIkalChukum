"use client";

import { useState, useEffect } from "react";
import { 
  getOrdersAction, 
  getActiveWarehousesAction, 
  updateOrderStatusAction,
  acknowledgeOrderAction,
  buyShippoLabelAction,
  scheduleShippoPickupAction
} from "./actions";

interface Warehouse {
  id: string;
  name: string;
  city: string;
  country: string;
}

interface QuoteItem {
  id: string;
  quantity: number;
  product: {
    id: string;
    sku: string;
    name: string;
  };
}

interface Order {
  id: string;
  quoteId: string;
  warehouseId: string | null;
  status: "PENDING" | "PREPARING" | "SHIPPED" | "DELIVERED" | "CANCELLED";
  scheduledDeliveryAt: string | null;
  deliveredAt: string | null;
  acknowledgedAt?: string | null;
  createdAt: string;
  warehouse: Warehouse | null;
  shippingLabelUrl?: string | null;
  trackingNumber?: string | null;
  shippoTransactionId?: string | null;
  shippoPickupId?: string | null;
  quote: {
    quoteNumber: string;
    subtotal: number;
    total: number;
    clientId: string;
    deliveryMethod: string;
    client: {
      name: string;
      address?: string | null;
      city?: string | null;
      state?: string | null;
      zip?: string | null;
      country?: string | null;
      phone?: string | null;
    };
    items: QuoteItem[];
    warehouseId?: string | null;
  };
}

interface PedidosClientProps {
  initialOrders: any[];
  initialWarehouses: any[];
  userRole: string;
  userWarehouseId: string | null;
}

export default function PedidosClient({ initialOrders, initialWarehouses, userRole, userWarehouseId }: PedidosClientProps) {
  const [loading, setLoading] = useState(false);
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [orders, setOrders] = useState<Order[]>(initialOrders as any);
  const [warehouses, setWarehouses] = useState<Warehouse[]>(initialWarehouses as any);
  
  // State to track which card is selecting a warehouse
  const [selectingWarehouseForId, setSelectingWarehouseForId] = useState<string | null>(null);
  const [selectedWarehouseId, setSelectedWarehouseId] = useState("");

  // States for delivery date/time inputs (tracked per order ID)
  const [deliveryDates, setDeliveryDates] = useState<Record<string, string>>({});
  const [deliveryTimes, setDeliveryTimes] = useState<Record<string, string>>({});

  // States for Shippo Label Generation Modal
  const [shippoRatesOrderId, setShippoRatesOrderId] = useState<string | null>(null);
  const [shippingRates, setShippingRates] = useState<any[]>([]);
  const [loadingRates, setLoadingRates] = useState(false);
  const [shippoError, setShippoError] = useState<string | null>(null);
  const [selectedRateId, setSelectedRateId] = useState("");

  // States for Shippo Pickup Modal
  const [pickupOrderId, setPickupOrderId] = useState<string | null>(null);
  const [pickupDate, setPickupDate] = useState("");
  const [pickupStartTime, setPickupStartTime] = useState("09:00");
  const [pickupEndTime, setPickupEndTime] = useState("17:00");
  const [pickupLocation, setPickupLocation] = useState("Warehouse");
  const [schedulingPickup, setSchedulingPickup] = useState(false);

  const canModify = userRole === "ADMIN" || userRole === "GERENTE";

  const handleOpenShippoModal = async (orderId: string) => {
    setShippoRatesOrderId(orderId);
    setShippingRates([]);
    setLoadingRates(true);
    setShippoError(null);
    setSelectedRateId("");

    const order = orders.find(o => o.id === orderId);
    if (!order) {
      setShippoError("Pedido no encontrado");
      setLoadingRates(false);
      return;
    }

    const originWarehouseId = order.warehouseId || order.quote.warehouseId;
    const destinationClientId = order.quote.clientId;

    // Calcular cantidad de bultos reales (1 Kit = 4 bultos, 1 Saco o Bidón suelto = 1 bulto)
    const parcelsCount = Math.max(
      1,
      Math.ceil(
        order.quote.items.reduce((sum, it) => {
          const isKit = it.product.sku?.startsWith("KIT-") || it.product.name.toLowerCase().includes("kit");
          return sum + it.quantity * (isKit ? 4 : 1);
        }, 0)
      )
    );
    const kitsCount = Math.max(1, Math.ceil(parcelsCount / 4));

    try {
      const response = await fetch("/api/shipping/rates", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          originWarehouseId,
          destinationClientId,
          kitsCount,
          parcelsCount
        })
      });

      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || "Error al obtener tarifas de Shippo");
      }

      if (data.rates && data.rates.length > 0) {
        setShippingRates(data.rates);
        setSelectedRateId(data.rates[0].object_id);
      } else {
        setShippingRates([]);
        throw new Error("No se encontraron tarifas de Shippo disponibles.");
      }
    } catch (err: any) {
      console.error(err);
      setShippoError(err.message || "Error al cotizar.");
    } finally {
      setLoadingRates(false);
    }
  };

  const handleBuyLabel = async () => {
    if (!shippoRatesOrderId || !selectedRateId) return;

    setUpdatingId(shippoRatesOrderId);
    setShippoRatesOrderId(null);

    const res = await buyShippoLabelAction(shippoRatesOrderId, selectedRateId);
    
    setUpdatingId(null);
    if (res.success) {
      alert(`Guía comprada exitosamente. Código de rastreo: ${res.trackingNumber}`);
      loadData();
    } else {
      alert("Error al comprar guía: " + res.error);
    }
  };

  const handleOpenPickupModal = (orderId: string) => {
    setPickupOrderId(orderId);
    
    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);
    
    if (tomorrow.getDay() === 6) { // Sábado
      tomorrow.setDate(tomorrow.getDate() + 2);
    } else if (tomorrow.getDay() === 0) { // Domingo
      tomorrow.setDate(tomorrow.getDate() + 1);
    }

    const year = tomorrow.getFullYear();
    const month = String(tomorrow.getMonth() + 1).padStart(2, "0");
    const day = String(tomorrow.getDate()).padStart(2, "0");
    
    setPickupDate(`${year}-${month}-${day}`);
    setPickupStartTime("09:00");
    setPickupEndTime("17:00");
    setPickupLocation("Warehouse");
  };

  const handleSchedulePickup = async () => {
    if (!pickupOrderId || !pickupDate || !pickupStartTime || !pickupEndTime) {
      alert("Por favor completa todos los campos requeridos.");
      return;
    }

    setSchedulingPickup(true);
    const res = await scheduleShippoPickupAction(
      pickupOrderId,
      pickupDate,
      pickupStartTime,
      pickupEndTime,
      pickupLocation
    );
    setSchedulingPickup(false);
    
    if (res.success) {
      alert("Recolección programada exitosamente con Shippo.");
      setPickupOrderId(null);
      loadData();
    } else {
      alert("Error al programar recolección: " + res.error);
    }
  };

  const loadData = async () => {
    setLoading(true);
    const ordersRes = await getOrdersAction();
    if (ordersRes.success) {
      setOrders(ordersRes.orders as any);
    } else {
      alert("Error al cargar pedidos: " + ordersRes.error);
    }

    const whsRes = await getActiveWarehousesAction();
    if (whsRes.success) {
      setWarehouses(whsRes.warehouses);
      if (whsRes.warehouses.length > 0 && !selectedWarehouseId) {
        setSelectedWarehouseId(whsRes.warehouses[0].id);
      }
    }
    setLoading(false);
  };

  const handleUpdateStatus = async (
    orderId: string,
    newStatus: "PENDING" | "PREPARING" | "SHIPPED" | "DELIVERED" | "CANCELLED",
    warehouseId?: string,
    scheduledDeliveryAt?: string
  ) => {
    const isBodegaAllowed = userRole === "BODEGA" && (newStatus === "PREPARING" || newStatus === "SHIPPED");
    if (!canModify && !isBodegaAllowed) {
      alert("No tienes permisos para modificar pedidos.");
      return;
    }

    setUpdatingId(orderId);
    const res = await updateOrderStatusAction(orderId, newStatus, warehouseId, scheduledDeliveryAt);
    if (res.success) {
      setSelectingWarehouseForId(null);
      await loadData();
    } else {
      alert("Error al actualizar estado: " + res.error);
    }
    setUpdatingId(null);
  };

  const handleAcknowledge = async (orderId: string) => {
    setUpdatingId(orderId);
    const res = await acknowledgeOrderAction(orderId);
    if (res.success) {
      await loadData();
    } else {
      alert("Error al confirmar recepción: " + res.error);
    }
    setUpdatingId(null);
  };

  // Filter orders by warehouse for BODEGA role
  const filteredOrders = userRole === "BODEGA" && userWarehouseId
    ? orders.filter(o => o.warehouseId === userWarehouseId)
    : orders;

  // Group orders by columns
  const pendingOrders = filteredOrders.filter(o => o.status === "PENDING");
  const preparingOrders = filteredOrders.filter(o => o.status === "PREPARING");
  const shippedOrders = filteredOrders.filter(o => o.status === "SHIPPED");
  const deliveredOrders = filteredOrders.filter(o => o.status === "DELIVERED");
  const cancelledOrders = filteredOrders.filter(o => o.status === "CANCELLED");

  const columns = [
    {
      id: "PENDING" as const,
      title: "Por Procesar",
      color: "#ff9f43",
      orders: pendingOrders,
      actionButton: (order: Order) => (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', marginTop: '12px' }}>
          {selectingWarehouseForId === order.id ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', background: 'rgba(255,255,255,0.03)', padding: '10px', borderRadius: '8px', border: '1px solid var(--border-color)' }}>
              <label style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', fontWeight: 600 }}>Seleccionar Bodega:</label>
              <select
                value={selectedWarehouseId}
                onChange={(e) => setSelectedWarehouseId(e.target.value)}
                style={{
                  width: '100%',
                  background: 'var(--bg-app)',
                  border: '1px solid var(--border-color)',
                  borderRadius: '6px',
                  padding: '6px',
                  color: '#ffffff',
                  fontSize: '0.8rem'
                }}
              >
                {warehouses.map(w => (
                  <option key={w.id} value={w.id}>{w.name}</option>
                ))}
              </select>
              <div style={{ display: 'flex', gap: '6px', marginTop: '4px' }}>
                <button
                  onClick={() => handleUpdateStatus(order.id, "PREPARING", selectedWarehouseId)}
                  disabled={updatingId === order.id}
                  style={{
                    flex: 1,
                    background: 'var(--primary-teal)',
                    border: 'none',
                    borderRadius: '4px',
                    color: '#ffffff',
                    padding: '6px',
                    fontSize: '0.75rem',
                    fontWeight: 700,
                    cursor: 'pointer'
                  }}
                >
                  Confirmar
                </button>
                <button
                  onClick={() => setSelectingWarehouseForId(null)}
                  style={{
                    background: 'none',
                    border: '1px solid var(--border-color)',
                    borderRadius: '4px',
                    color: 'var(--text-secondary)',
                    padding: '6px 10px',
                    fontSize: '0.75rem',
                    cursor: 'pointer'
                  }}
                >
                  X
                </button>
              </div>
            </div>
          ) : (
            <>
              {canModify && (
                <div style={{ display: 'flex', gap: '8px' }}>
                  <button
                    onClick={() => {
                      const whId = order.warehouseId || order.quote.warehouseId;
                      if (whId) {
                        handleUpdateStatus(order.id, "PREPARING", whId);
                      } else {
                        setSelectingWarehouseForId(order.id);
                        if (warehouses.length > 0) setSelectedWarehouseId(warehouses[0].id);
                      }
                    }}
                    disabled={updatingId === order.id}
                    style={{
                      flex: 1,
                      background: 'linear-gradient(135deg, var(--primary-teal) 0%, #156066 100%)',
                      border: 'none',
                      borderRadius: '8px',
                      color: '#ffffff',
                      padding: '8px 12px',
                      fontSize: '0.8rem',
                      fontWeight: 700,
                      cursor: 'pointer'
                    }}
                  >
                    Iniciar Surtido
                  </button>
                  <button
                    onClick={() => handleUpdateStatus(order.id, "CANCELLED")}
                    disabled={updatingId === order.id}
                    style={{
                      background: 'rgba(239, 68, 68, 0.1)',
                      border: '1px solid rgba(239, 68, 68, 0.2)',
                      borderRadius: '8px',
                      color: '#ef4444',
                      padding: '8px 12px',
                      fontSize: '0.8rem',
                      fontWeight: 600,
                      cursor: 'pointer'
                    }}
                  >
                    Cancelar
                  </button>
                </div>
              )}
              {!canModify && userRole === "BODEGA" && (
                <div style={{ display: 'flex', gap: '8px' }}>
                  <button
                    onClick={() => handleUpdateStatus(order.id, "PREPARING", order.warehouseId || order.quote.warehouseId || undefined)}
                    disabled={updatingId === order.id}
                    style={{
                      flex: 1,
                      background: 'linear-gradient(135deg, var(--primary-teal) 0%, #156066 100%)',
                      border: 'none',
                      borderRadius: '8px',
                      color: '#ffffff',
                      padding: '8px 12px',
                      fontSize: '0.8rem',
                      fontWeight: 700,
                      cursor: 'pointer'
                    }}
                  >
                    Pedido recibido
                  </button>
                </div>
              )}
            </>
          )}
        </div>
      )
    },
    {
      id: "PREPARING" as const,
      title: "En Preparación / Picking",
      color: "var(--primary-teal)",
      orders: preparingOrders,
      actionButton: (order: Order) => {
        const isBodega = userRole === "BODEGA";
        const isMiamiOrder =
          order.warehouse?.country === "Estados Unidos" ||
          order.warehouse?.name?.toLowerCase().includes("miami");
        const defaultDate = new Date().toLocaleDateString("en-CA", {
          timeZone: isMiamiOrder ? "America/New_York" : "America/Mexico_City",
        });
        const dateValue = deliveryDates[order.id] ?? defaultDate;
        const timeValue = deliveryTimes[order.id] || "";

        const renderFulfillmentInputs = () => (
          <div style={{ 
            display: 'flex', 
            flexDirection: 'column', 
            gap: '8px', 
            background: 'rgba(155, 89, 182, 0.08)', 
            padding: '10px 12px', 
            borderRadius: '10px', 
            border: '1px solid rgba(155, 89, 182, 0.2)',
            marginBottom: '8px' 
          }}>
            <span style={{ fontSize: '0.72rem', color: '#d7bde2', fontWeight: 700, display: 'flex', alignItems: 'center', gap: '5px' }}>
              📅 {order.quote.deliveryMethod === 'RECOLECTA' ? 'Disponibilidad para Recolección:' : 'Disponibilidad para Entrega:'}
            </span>
            <div style={{ display: 'flex', gap: '8px' }}>
              <div style={{ flex: 1.2 }}>
                <input
                  type="date"
                  value={dateValue}
                  onChange={(e) => setDeliveryDates(prev => ({ ...prev, [order.id]: e.target.value }))}
                  style={{
                    width: '100%',
                    background: 'rgba(0, 0, 0, 0.4)',
                    border: '1px solid rgba(255, 255, 255, 0.12)',
                    borderRadius: '6px',
                    padding: '6px 8px',
                    color: '#ffffff',
                    fontSize: '0.75rem',
                    outline: 'none'
                  }}
                />
              </div>
              <div style={{ flex: 1 }}>
                <input
                  type="time"
                  value={timeValue}
                  onChange={(e) => setDeliveryTimes(prev => ({ ...prev, [order.id]: e.target.value }))}
                  style={{
                    width: '100%',
                    background: 'rgba(0, 0, 0, 0.4)',
                    border: '1px solid rgba(255, 255, 255, 0.12)',
                    borderRadius: '6px',
                    padding: '6px 8px',
                    color: '#ffffff',
                    fontSize: '0.75rem',
                    outline: 'none'
                  }}
                />
              </div>
            </div>
          </div>
        );

        if (isBodega) {
          if (!order.acknowledgedAt) {
            return (
              <div style={{ display: 'flex', marginTop: '12px' }}>
                <button
                  onClick={() => handleAcknowledge(order.id)}
                  disabled={updatingId === order.id}
                  style={{
                    flex: 1,
                    background: 'linear-gradient(135deg, var(--primary-teal) 0%, #156066 100%)',
                    border: 'none',
                    borderRadius: '8px',
                    color: '#ffffff',
                    padding: '8px 12px',
                    fontSize: '0.8rem',
                    fontWeight: 700,
                    cursor: 'pointer'
                  }}
                >
                  Confirmar Recepción (Enterado)
                </button>
              </div>
            );
          } else {
            const isMiamiEnvio = (order.warehouse?.country === "Estados Unidos" || order.warehouse?.name.toLowerCase().includes("miami")) && order.quote.deliveryMethod === "ENVIO";

            return (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', marginTop: '12px' }}>
                <span style={{ fontSize: '0.75rem', color: 'var(--primary-sage)', fontWeight: 600, textAlign: 'center' }}>
                  ✓ Enterado
                </span>
                
                {isMiamiEnvio && !order.shippingLabelUrl ? (
                  <button
                    onClick={() => handleOpenShippoModal(order.id)}
                    disabled={updatingId === order.id}
                    style={{
                      flex: 1,
                      background: 'linear-gradient(135deg, var(--primary-teal) 0%, #156066 100%)',
                      border: 'none',
                      borderRadius: '8px',
                      color: '#ffffff',
                      padding: '8px 12px',
                      fontSize: '0.8rem',
                      fontWeight: 700,
                      cursor: 'pointer'
                    }}
                  >
                    📦 Generar Guía Shippo
                  </button>
                ) : (
                  <>
                    {renderFulfillmentInputs()}
                    <button
                      onClick={() => {
                        if (!dateValue || !timeValue) {
                          alert("Por favor especifica la fecha y hora disponible para la entrega.");
                          return;
                        }
                        handleUpdateStatus(order.id, "SHIPPED", undefined, `${dateValue}T${timeValue}`);
                      }}
                      disabled={updatingId === order.id}
                      style={{
                        flex: 1,
                        background: 'linear-gradient(135deg, #9b59b6 0%, #7d3c98 100%)',
                        border: 'none',
                        borderRadius: '8px',
                        color: '#ffffff',
                        padding: '8px 12px',
                        fontSize: '0.8rem',
                        fontWeight: 700,
                        cursor: 'pointer'
                      }}
                    >
                      Listo - {order.quote.deliveryMethod === "RECOLECTA" ? "Recolección Programada" : "Entrega Programada"}
                    </button>
                  </>
                )}
              </div>
            );
          }
        }
        
        const isMiamiEnvio = (order.warehouse?.country === "Estados Unidos" || order.warehouse?.name.toLowerCase().includes("miami")) && order.quote.deliveryMethod === "ENVIO";

        return (
          canModify && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', marginTop: '12px' }}>
              {order.acknowledgedAt ? (
                <span style={{ fontSize: '0.75rem', color: 'var(--primary-sage)', fontWeight: 600, textAlign: 'center', marginBottom: '4px' }}>
                  ✓ Recibido en Bodega
                </span>
              ) : (
                <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)', textAlign: 'center', marginBottom: '4px' }}>
                  ⌛ Esperando recepción en bodega
                </span>
              )}
              
              {isMiamiEnvio && !order.shippingLabelUrl ? (
                <div style={{ display: 'flex', gap: '8px' }}>
                  <button
                    onClick={() => handleOpenShippoModal(order.id)}
                    disabled={updatingId === order.id}
                    style={{
                      flex: 1,
                      background: 'linear-gradient(135deg, var(--primary-teal) 0%, #156066 100%)',
                      border: 'none',
                      borderRadius: '8px',
                      color: '#ffffff',
                      padding: '8px 12px',
                      fontSize: '0.8rem',
                      fontWeight: 700,
                      cursor: 'pointer'
                    }}
                  >
                    📦 Generar Guía Shippo
                  </button>
                  <button
                    onClick={() => handleUpdateStatus(order.id, "CANCELLED")}
                    disabled={updatingId === order.id}
                    style={{
                      background: 'rgba(239, 68, 68, 0.1)',
                      border: '1px solid rgba(239, 68, 68, 0.2)',
                      borderRadius: '8px',
                      color: '#ef4444',
                      padding: '8px 12px',
                      fontSize: '0.8rem',
                      fontWeight: 600,
                      cursor: 'pointer'
                    }}
                  >
                    Cancelar
                  </button>
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                  {renderFulfillmentInputs()}
                  <div style={{ display: 'flex', gap: '8px' }}>
                    <button
                      onClick={() => {
                        if (!dateValue || !timeValue) {
                          alert("Por favor especifica la fecha y hora disponible para la entrega.");
                          return;
                        }
                        handleUpdateStatus(order.id, "SHIPPED", undefined, `${dateValue}T${timeValue}`);
                      }}
                      disabled={updatingId === order.id}
                      style={{
                        flex: 1,
                        background: 'linear-gradient(135deg, #9b59b6 0%, #7d3c98 100%)',
                        border: 'none',
                        borderRadius: '8px',
                        color: '#ffffff',
                        padding: '8px 12px',
                        fontSize: '0.8rem',
                        fontWeight: 700,
                        cursor: 'pointer'
                      }}
                    >
                      Listo - {order.quote.deliveryMethod === "RECOLECTA" ? "Recolección Programada" : "Entrega Programada"}
                    </button>
                    <button
                      onClick={() => handleUpdateStatus(order.id, "CANCELLED")}
                      disabled={updatingId === order.id}
                      style={{
                        background: 'rgba(239, 68, 68, 0.1)',
                        border: '1px solid rgba(239, 68, 68, 0.2)',
                        borderRadius: '8px',
                        color: '#ef4444',
                        padding: '8px 12px',
                        fontSize: '0.8rem',
                        fontWeight: 600,
                        cursor: 'pointer'
                      }}
                    >
                      Cancelar
                    </button>
                  </div>
                </div>
              )}
            </div>
          )
        );
      }
    },
    {
      id: "SHIPPED" as const,
      title: "Listo para Entrega Programada",
      color: "#9b59b6",
      orders: shippedOrders,
      actionButton: (order: Order) => (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', marginTop: '12px' }}>
          {order.shippingLabelUrl && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', background: 'rgba(255, 255, 255, 0.03)', padding: '8px', borderRadius: '8px', border: '1px solid rgba(255, 255, 255, 0.05)' }}>
              <span style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>
                📦 Tracking: <strong style={{ color: 'var(--primary-teal)' }}>{order.trackingNumber}</strong>
              </span>
              <div style={{ display: 'flex', gap: '6px' }}>
                <a
                  href={order.shippingLabelUrl}
                  target="_blank"
                  rel="noreferrer"
                  style={{
                    flex: 1,
                    textAlign: 'center',
                    background: 'rgba(255, 255, 255, 0.08)',
                    border: '1px solid var(--border-color)',
                    borderRadius: '6px',
                    color: '#ffffff',
                    padding: '6px',
                    fontSize: '0.75rem',
                    fontWeight: 600,
                    textDecoration: 'none',
                    cursor: 'pointer'
                  }}
                >
                  🖨️ Imprimir Guía
                </a>
                
                {order.shippoPickupId ? (
                  <span style={{
                    flex: 1,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    background: 'rgba(164, 189, 145, 0.1)',
                    border: '1px solid rgba(164, 189, 145, 0.2)',
                    borderRadius: '6px',
                    color: 'var(--primary-sage)',
                    fontSize: '0.7rem',
                    fontWeight: 700
                  }}>
                    ✓ Recogida OK
                  </span>
                ) : (
                  <button
                    type="button"
                    onClick={() => handleOpenPickupModal(order.id)}
                    style={{
                      flex: 1,
                      background: 'linear-gradient(135deg, var(--primary-teal) 0%, #156066 100%)',
                      border: 'none',
                      borderRadius: '6px',
                      color: '#ffffff',
                      padding: '6px',
                      fontSize: '0.75rem',
                      fontWeight: 700,
                      cursor: 'pointer'
                    }}
                  >
                    📅 Recolección
                  </button>
                )}
              </div>
            </div>
          )}

          {canModify && (
            <div style={{ display: 'flex', gap: '8px' }}>
              <button
                onClick={() => handleUpdateStatus(order.id, "DELIVERED")}
                disabled={updatingId === order.id}
                style={{
                  flex: 1,
                  background: 'linear-gradient(135deg, var(--primary-sage) 0%, #7d966a 100%)',
                  border: 'none',
                  borderRadius: '8px',
                  color: '#080b11',
                  padding: '8px 12px',
                  fontSize: '0.8rem',
                  fontWeight: 800,
                  cursor: 'pointer'
                }}
              >
                Marcar Entregado ✓
              </button>
              <button
                onClick={() => handleUpdateStatus(order.id, "CANCELLED")}
                disabled={updatingId === order.id}
                style={{
                  background: 'rgba(239, 68, 68, 0.1)',
                  border: '1px solid rgba(239, 68, 68, 0.2)',
                  borderRadius: '8px',
                  color: '#ef4444',
                  padding: '8px 12px',
                  fontSize: '0.8rem',
                  fontWeight: 600,
                  cursor: 'pointer'
                }}
              >
                Cancelar
              </button>
            </div>
          )}
        </div>
      )
    },
    {
      id: "DELIVERED" as const,
      title: "Entregados (Comisión)",
      color: "var(--primary-sage)",
      orders: deliveredOrders,
      actionButton: (order: Order) => (
        <div style={{
          marginTop: '12px',
          background: 'rgba(164, 189, 145, 0.1)',
          border: '1px solid rgba(164, 189, 145, 0.2)',
          borderRadius: '8px',
          padding: '8px 12px',
          color: 'var(--primary-sage)',
          fontSize: '0.75rem',
          fontWeight: 700,
          textAlign: 'center',
          display: 'flex',
          flexDirection: 'column',
          gap: '2px'
        }}>
          <span>ENTREGADO CORRECTAMENTE</span>
          <span style={{ fontSize: '0.7rem', color: 'var(--text-secondary)' }}>
            Comisión de Venta: ${(order.quote.subtotal * 0.03).toLocaleString('es-MX', { minimumFractionDigits: 2 })} MXN (3%)
          </span>
        </div>
      )
    },
    {
      id: "CANCELLED" as const,
      title: "Cancelados",
      color: "#ef4444",
      orders: cancelledOrders,
      actionButton: (order: Order) => (
        canModify && (
          <div style={{ display: 'flex', gap: '8px', marginTop: '12px' }}>
            <button
              onClick={() => handleUpdateStatus(order.id, "PENDING")}
              disabled={updatingId === order.id}
              style={{
                flex: 1,
                background: 'rgba(255, 255, 255, 0.05)',
                border: '1px solid var(--border-color)',
                borderRadius: '8px',
                color: 'var(--text-main)',
                padding: '8px 12px',
                fontSize: '0.8rem',
                fontWeight: 700,
                cursor: 'pointer'
              }}
            >
              🔄 Reabrir Pedido
            </button>
          </div>
        )
      )
    }
  ];

  return (
    <div style={{ display: 'flex', gap: '20px', overflowX: 'auto', paddingBottom: '20px', minHeight: '65vh', alignItems: 'flex-start' }}>
      {columns.map((col, idx) => (
        <div key={idx} className="glass-card" style={{ 
          minWidth: '320px', 
          maxWidth: '320px', 
          padding: '18px', 
          display: 'flex',
          flexDirection: 'column',
          gap: '14px',
          background: 'rgba(12, 15, 23, 0.65)',
          border: '1px solid rgba(255, 255, 255, 0.06)',
          borderRadius: '20px',
          flexShrink: 0
        }}>
          {/* Column Header */}
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <div style={{ width: '8px', height: '8px', borderRadius: '50%', background: col.color, boxShadow: `0 0 8px ${col.color}` }}></div>
              <h3 style={{ fontSize: '0.92rem', fontWeight: 800, color: '#ffffff', letterSpacing: '-0.2px' }}>{col.title}</h3>
            </div>
            <span style={{ 
              fontSize: '0.75rem', 
              fontWeight: 800, 
              padding: '2px 8px', 
              borderRadius: '12px', 
              background: `${col.color}20`, 
              color: col.color, 
              border: `1px solid ${col.color}40` 
            }}>
              {col.orders.length}
            </span>
          </div>

          {/* Column Content */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '14px', minHeight: '100px' }}>
            {col.orders.length === 0 ? (
              <div style={{
                fontSize: '0.8rem',
                color: 'var(--text-muted)',
                textAlign: 'center',
                padding: '30px 10px',
                border: '1px dashed var(--border-color)',
                borderRadius: '12px'
              }}>
                Sin pedidos en este estado
              </div>
            ) : (
              col.orders.map((order) => {
                // Extract items string list
                const itemsList = order.quote.items.map(item => 
                  `${item.quantity.toFixed(1)} ${item.quantity === 1 ? 'saco' : 'sacos'} - ${item.product.name}`
                ).join(", ");

                const dateStr = new Date(order.createdAt).toLocaleDateString("es-MX", {
                  day: "2-digit",
                  month: "short"
                });

                const isPendingSave = updatingId === order.id;
                const fullFolio = order.quote.quoteNumber;
                const folioMatch = fullFolio.match(/COT-\d+/i) || fullFolio.match(/COT-\d{4}-\d+/i);
                const shortFolio = folioMatch ? folioMatch[0] : fullFolio.split("-").slice(0, 2).join("-");

                return (
                  <div key={order.id} className="glass-card" style={{ 
                    padding: '16px', 
                    borderLeft: `4px solid ${col.color}`,
                    background: 'rgba(18, 24, 38, 0.85)',
                    backdropFilter: 'blur(12px)',
                    WebkitBackdropFilter: 'blur(12px)',
                    borderTop: '1px solid rgba(255, 255, 255, 0.07)',
                    borderRight: '1px solid rgba(255, 255, 255, 0.07)',
                    borderBottom: '1px solid rgba(255, 255, 255, 0.07)',
                    boxShadow: '0 4px 20px rgba(0, 0, 0, 0.3)',
                    borderRadius: '16px',
                    opacity: isPendingSave ? 0.6 : 1,
                    transition: 'all 0.2s cubic-bezier(0.4, 0, 0.2, 1)'
                  }}>
                    {/* Top: Folio Badge & Date */}
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' }}>
                      <span 
                        title={fullFolio}
                        style={{ 
                          fontSize: '0.78rem', 
                          fontWeight: 800, 
                          color: 'var(--primary-teal)',
                          background: 'rgba(29, 128, 136, 0.12)',
                          border: '1px solid rgba(29, 128, 136, 0.3)',
                          padding: '3px 8px',
                          borderRadius: '6px',
                          letterSpacing: '0.3px'
                        }}
                      >
                        {shortFolio}
                      </span>
                      <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)', fontWeight: 500 }}>
                        {dateStr}
                      </span>
                    </div>
                    
                    {/* Client Name */}
                    <h4 style={{ fontSize: '1.05rem', fontWeight: 800, color: '#ffffff', marginBottom: '8px', letterSpacing: '-0.2px' }}>
                      {order.quote.client.name}
                    </h4>
                    
                    {/* Delivery Method & Warehouse Badges Row */}
                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap', marginBottom: '10px' }}>
                      <span style={{
                        fontSize: '0.72rem',
                        fontWeight: 700,
                        color: order.quote.deliveryMethod === "ENVIO" ? '#60a5fa' : '#34d399',
                        background: order.quote.deliveryMethod === "ENVIO" ? 'rgba(96, 165, 250, 0.1)' : 'rgba(52, 211, 153, 0.1)',
                        border: `1px solid ${order.quote.deliveryMethod === "ENVIO" ? 'rgba(96, 165, 250, 0.25)' : 'rgba(52, 211, 153, 0.25)'}`,
                        padding: '3px 8px',
                        borderRadius: '6px'
                      }}>
                        {order.quote.deliveryMethod === "ENVIO" ? "🚚 A Domicilio" : "🛍️ Recolecta"}
                      </span>

                      {order.warehouse && (
                        <span style={{
                          fontSize: '0.72rem',
                          fontWeight: 700,
                          color: 'var(--primary-sage)',
                          background: 'rgba(164, 189, 145, 0.1)',
                          border: '1px solid rgba(164, 189, 145, 0.25)',
                          padding: '3px 8px',
                          borderRadius: '6px'
                        }}>
                          📍 {order.warehouse.name.replace("Bodega ", "")}
                        </span>
                      )}
                    </div>

                    {/* Dirección de Entrega (Solo para ENVIO) */}
                    {order.quote.deliveryMethod === "ENVIO" && (
                      <div style={{ 
                        fontSize: '0.74rem', 
                        color: 'var(--text-secondary)', 
                        background: 'rgba(0, 0, 0, 0.25)', 
                        padding: '8px 10px', 
                        borderRadius: '8px', 
                        border: '1px solid rgba(255, 255, 255, 0.06)',
                        marginBottom: '10px',
                        lineHeight: '1.4'
                      }}>
                        <div style={{ color: '#93c5fd', fontWeight: 700, marginBottom: '2px', fontSize: '0.7rem', textTransform: 'uppercase' }}>
                          📍 Destino de Entrega
                        </div>
                        <div>{order.quote.client.address || "Dirección no especificada"}</div>
                        <div>{order.quote.client.city}{order.quote.client.state ? `, ${order.quote.client.state}` : ""} {order.quote.client.zip || ""}</div>
                        {order.quote.client.phone && (
                          <div style={{ marginTop: '4px', color: 'var(--primary-sage)', fontWeight: 600 }}>
                            📞 {order.quote.client.phone}
                          </div>
                        )}
                      </div>
                    )}
                    
                    {/* Products & Delivery Box */}
                    <div style={{ 
                      background: 'rgba(255, 255, 255, 0.03)', 
                      border: '1px solid rgba(255, 255, 255, 0.06)',
                      borderRadius: '10px',
                      padding: '8px 10px',
                      marginBottom: '10px'
                    }}>
                      <div style={{ display: 'flex', alignItems: 'flex-start', gap: '6px', fontSize: '0.8rem', color: '#e5e7eb', fontWeight: 600 }}>
                        <span style={{ color: 'var(--primary-teal)', fontSize: '0.85rem' }}>📦</span>
                        <span style={{ lineHeight: 1.35 }}>{itemsList}</span>
                      </div>
                      {order.scheduledDeliveryAt && (order.status === "SHIPPED" || order.status === "DELIVERED") && (
                        <div style={{ 
                          display: 'flex', 
                          alignItems: 'center', 
                          gap: '6px', 
                          fontSize: '0.72rem', 
                          color: '#ff9f43',
                          marginTop: '6px',
                          paddingTop: '6px',
                          borderTop: '1px dashed rgba(255, 255, 255, 0.06)',
                          fontWeight: 600
                        }}>
                          <span>📅 {order.quote.deliveryMethod === "RECOLECTA" ? "Recolección" : "Entrega"}: {new Date(order.scheduledDeliveryAt).toLocaleString('es-MX', {
                            day: '2-digit',
                            month: 'short',
                            hour: '2-digit',
                            minute: '2-digit',
                            timeZone: (order.warehouse?.country === "Estados Unidos" || order.warehouse?.name?.toLowerCase().includes("miami"))
                              ? "America/New_York"
                              : "America/Mexico_City"
                          })}</span>
                        </div>
                      )}
                    </div>

                    {/* Botón de Nota de Empaque (Disponible en PREPARING, SHIPPED, DELIVERED) */}
                    {(order.status === "PREPARING" || order.status === "SHIPPED" || order.status === "DELIVERED") && (
                      <div style={{ marginBottom: '8px' }}>
                        <a
                          href={`/pedidos/${order.id}/imprimir-nota`}
                          target="_blank"
                          rel="noreferrer"
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            gap: '6px',
                            width: '100%',
                            textAlign: 'center',
                            background: 'rgba(164, 189, 145, 0.08)',
                            border: '1px solid rgba(164, 189, 145, 0.2)',
                            borderRadius: '8px',
                            color: 'var(--primary-sage)',
                            padding: '6px 10px',
                            fontSize: '0.75rem',
                            fontWeight: 700,
                            textDecoration: 'none',
                            cursor: 'pointer',
                            transition: 'all 0.2s ease'
                          }}
                        >
                          📄 Nota de Empaque
                        </a>
                      </div>
                    )}

                    {/* Administrador Status Quick Override (Compact & Sleek) */}
                    {canModify && (
                      <div style={{ 
                        display: 'flex', 
                        alignItems: 'center', 
                        justifyContent: 'space-between',
                        gap: '8px',
                        marginTop: '8px',
                        paddingTop: '8px',
                        borderTop: '1px solid rgba(255, 255, 255, 0.06)'
                      }}>
                        <span style={{ fontSize: '0.7rem', color: 'var(--text-muted)', fontWeight: 600, display: 'flex', alignItems: 'center', gap: '4px', flexShrink: 0 }}>
                          ⚙️ Estado:
                        </span>
                        <select
                          value={order.status}
                          onChange={(e) => {
                            const targetVal = e.target.value as any;
                            const whId = targetVal === "PREPARING" ? (order.warehouseId || order.quote.warehouseId || undefined) : undefined;
                            handleUpdateStatus(order.id, targetVal, whId);
                          }}
                          disabled={updatingId === order.id}
                          style={{
                            flex: 1,
                            background: 'rgba(0, 0, 0, 0.4)',
                            border: '1px solid rgba(255, 255, 255, 0.1)',
                            borderRadius: '6px',
                            padding: '4px 8px',
                            color: '#ffffff',
                            fontSize: '0.72rem',
                            fontWeight: 600,
                            outline: 'none',
                            cursor: 'pointer'
                          }}
                        >
                          <option value="PENDING">⌛ Por Procesar</option>
                          <option value="PREPARING">🔧 En Preparación</option>
                          <option value="SHIPPED">🚚 Listo / Programado</option>
                          <option value="DELIVERED">✅ Entregado</option>
                          <option value="CANCELLED">❌ Cancelado</option>
                        </select>
                      </div>
                    )}

                    {isPendingSave && (
                      <div style={{ fontSize: '0.75rem', color: 'var(--primary-teal)', fontWeight: 'bold', margin: '8px 0' }}>
                        Actualizando base de datos...
                      </div>
                    )}

                    {col.actionButton(order)}
                  </div>
                );
              })
            )}
          </div>
        </div>
      ))}

      {/* Modal 1: Generar Guía de Envío (Shippo) */}
      {shippoRatesOrderId && (
        <div style={{
          position: 'fixed',
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          backgroundColor: 'rgba(0, 0, 0, 0.75)',
          backdropFilter: 'blur(8px)',
          display: 'flex',
          justifyContent: 'center',
          alignItems: 'center',
          zIndex: 1000,
          padding: '20px'
        }}>
          <div className="glass-card" style={{
            width: '100%',
            maxWidth: '500px',
            backgroundColor: '#0c0f17',
            border: '1px solid var(--border-color)',
            borderRadius: '24px',
            padding: '24px',
            boxShadow: '0 20px 40px rgba(0, 0, 0, 0.5)'
          }}>
            <h3 style={{ fontSize: '1.2rem', fontWeight: 700, color: '#ffffff', marginBottom: '16px' }}>
              📦 Generar Guía de Envío (Shippo)
            </h3>

            {loadingRates && (
              <div style={{ textAlign: 'center', padding: '30px 0' }}>
                <span style={{ fontSize: '0.9rem', color: 'var(--primary-teal)', fontWeight: 600 }}>
                  ⌛ Consultando tarifas en tiempo real con Shippo...
                </span>
              </div>
            )}

            {shippoError && (
              <div style={{
                color: '#ef4444',
                fontSize: '0.85rem',
                padding: '12px',
                borderRadius: '8px',
                background: 'rgba(239, 68, 68, 0.05)',
                border: '1px solid rgba(239, 68, 68, 0.15)',
                marginBottom: '16px'
              }}>
                ⚠️ Error al cotizar: {shippoError}
              </div>
            )}

            {!loadingRates && !shippoError && shippingRates.length > 0 && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', marginBottom: '20px' }}>
                <label style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
                  Selecciona la tarifa para comprar la guía:
                </label>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', maxHeight: '200px', overflowY: 'auto' }}>
                  {shippingRates.map((r) => {
                    const isSelected = selectedRateId === r.object_id;
                    return (
                      <div
                        key={r.object_id}
                        onClick={() => setSelectedRateId(r.object_id)}
                        style={{
                          padding: '12px',
                          borderRadius: '8px',
                          border: `1px solid ${isSelected ? 'var(--primary-teal)' : 'var(--border-color)'}`,
                          background: isSelected ? 'rgba(19, 224, 185, 0.05)' : 'rgba(255, 255, 255, 0.01)',
                          cursor: 'pointer',
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          transition: 'all 0.2s ease'
                        }}
                      >
                        <div>
                          <strong style={{ fontSize: '0.85rem', color: '#ffffff' }}>{r.provider}</strong>
                          <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)', display: 'block' }}>
                            {r.servicelevel} ({r.estimated_days} + 1 día margen)
                          </span>
                        </div>
                        <div style={{ textAlign: 'right' }}>
                          <strong style={{ fontSize: '0.95rem', color: 'var(--primary-teal)' }}>
                            ${parseFloat(r.amount).toFixed(2)} {r.currency}
                          </strong>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            <div style={{ display: 'flex', gap: '12px', justifyContent: 'flex-end' }}>
              <button
                type="button"
                onClick={() => setShippoRatesOrderId(null)}
                style={{
                  background: 'none',
                  border: '1px solid var(--border-color)',
                  borderRadius: '10px',
                  color: 'var(--text-secondary)',
                  padding: '10px 16px',
                  fontSize: '0.85rem',
                  cursor: 'pointer'
                }}
              >
                Cancelar
              </button>
              {!loadingRates && shippingRates.length > 0 && (
                <button
                  type="button"
                  onClick={handleBuyLabel}
                  disabled={!selectedRateId}
                  style={{
                    background: 'linear-gradient(135deg, var(--primary-teal) 0%, #156066 100%)',
                    border: 'none',
                    borderRadius: '10px',
                    color: '#ffffff',
                    padding: '10px 20px',
                    fontSize: '0.85rem',
                    fontWeight: 700,
                    cursor: 'pointer'
                  }}
                >
                  Comprar Guía
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Modal 2: Programar Recolección (Shippo Pickups) */}
      {pickupOrderId && (
        <div style={{
          position: 'fixed',
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          backgroundColor: 'rgba(0, 0, 0, 0.75)',
          backdropFilter: 'blur(8px)',
          display: 'flex',
          justifyContent: 'center',
          alignItems: 'center',
          zIndex: 1000,
          padding: '20px'
        }}>
          <div className="glass-card" style={{
            width: '100%',
            maxWidth: '450px',
            backgroundColor: '#0c0f17',
            border: '1px solid var(--border-color)',
            borderRadius: '24px',
            padding: '24px',
            boxShadow: '0 20px 40px rgba(0, 0, 0, 0.5)'
          }}>
            <h3 style={{ fontSize: '1.2rem', fontWeight: 700, color: '#ffffff', marginBottom: '16px' }}>
              📅 Programar Recolección
            </h3>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', marginBottom: '20px' }}>
              <div>
                <label style={{ display: 'block', fontSize: '0.75rem', color: 'var(--text-muted)', marginBottom: '4px' }}>
                  Fecha de recolección:
                </label>
                <input
                  type="date"
                  value={pickupDate}
                  onChange={(e) => setPickupDate(e.target.value)}
                  style={{
                    width: '100%',
                    padding: '10px',
                    borderRadius: '8px',
                    border: '1px solid var(--border-color)',
                    backgroundColor: 'rgba(255,255,255,0.02)',
                    color: '#ffffff'
                  }}
                />
              </div>

              <div style={{ display: 'flex', gap: '10px' }}>
                <div style={{ flex: 1 }}>
                  <label style={{ display: 'block', fontSize: '0.75rem', color: 'var(--text-muted)', marginBottom: '4px' }}>
                    Hora inicio:
                  </label>
                  <input
                    type="time"
                    value={pickupStartTime}
                    onChange={(e) => setPickupStartTime(e.target.value)}
                    style={{
                      width: '100%',
                      padding: '10px',
                      borderRadius: '8px',
                      border: '1px solid var(--border-color)',
                      backgroundColor: 'rgba(255,255,255,0.02)',
                      color: '#ffffff'
                    }}
                  />
                </div>
                <div style={{ flex: 1 }}>
                  <label style={{ display: 'block', fontSize: '0.75rem', color: 'var(--text-muted)', marginBottom: '4px' }}>
                    Hora fin:
                  </label>
                  <input
                    type="time"
                    value={pickupEndTime}
                    onChange={(e) => setPickupEndTime(e.target.value)}
                    style={{
                      width: '100%',
                      padding: '10px',
                      borderRadius: '8px',
                      border: '1px solid var(--border-color)',
                      backgroundColor: 'rgba(255,255,255,0.02)',
                      color: '#ffffff'
                    }}
                  />
                </div>
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.75rem', color: 'var(--text-muted)', marginBottom: '4px' }}>
                  Ubicación física del paquete:
                </label>
                <select
                  value={pickupLocation}
                  onChange={(e) => setPickupLocation(e.target.value)}
                  style={{
                    width: '100%',
                    padding: '10px',
                    borderRadius: '8px',
                    border: '1px solid var(--border-color)',
                    backgroundColor: 'rgba(255,255,255,0.02)',
                    color: '#ffffff'
                  }}
                >
                  <option value="Warehouse">Bodega / Almacén</option>
                  <option value="Front Door">Puerta Principal</option>
                  <option value="Reception">Recepción</option>
                  <option value="Back Door">Puerta Trasera</option>
                </select>
              </div>
            </div>

            <div style={{ display: 'flex', gap: '12px', justifyContent: 'flex-end' }}>
              <button
                type="button"
                onClick={() => setPickupOrderId(null)}
                disabled={schedulingPickup}
                style={{
                  background: 'none',
                  border: '1px solid var(--border-color)',
                  borderRadius: '10px',
                  color: 'var(--text-secondary)',
                  padding: '10px 16px',
                  fontSize: '0.85rem',
                  cursor: 'pointer'
                }}
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={handleSchedulePickup}
                disabled={schedulingPickup}
                style={{
                  background: 'linear-gradient(135deg, var(--primary-teal) 0%, #156066 100%)',
                  border: 'none',
                  borderRadius: '10px',
                  color: '#ffffff',
                  padding: '10px 20px',
                  fontSize: '0.85rem',
                  fontWeight: 700,
                  cursor: 'pointer'
                }}
              >
                {schedulingPickup ? "Programando..." : "Confirmar Recolección"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
