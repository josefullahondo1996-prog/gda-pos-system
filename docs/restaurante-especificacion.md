# Restaurante en PyPos — inventario operativo

## Relaciones

El POS y el catálogo crean pedidos con precios calculados en el servidor. Las comandas de mesa comparten mesa y catálogo. La distribución crea tareas persistentes por estación según categoría y ubicación. La cuenta se habilita al completar las estaciones. El cobro reutiliza registrar_venta mediante el vínculo de pedidos QR, con caja e inventario del POS. Delivery conserva su estado de entrega separado de la preparación. La asignación y el aviso push son pasos independientes después de crear el pedido.

## Pantallas y acciones

Las acciones de referencia se describen según los controles observados. Los efectos de persistencia indicados corresponden a PyPos. Los estados internos del proveedor y los controles no inspeccionados siguen pendientes.

| Pantalla y control | Abre o solicita | Validación y efecto en PyPos | Relación |
|---|---|---|---|
| POS · Nuevo pedido | Selector de destino | Confirma antes de descartar una comanda sin enviar | Mesa, delivery o retiro |
| POS · Gastos / Repartidores / Catálogo | Abre el módulo correspondiente | Confirma salida si hay una comanda sin enviar | Gastos, Delivery y Carta |
| POS · Mesas | Mapa con filtros | Selecciona mesa activa | Cuenta |
| POS · Menú / Servicios | Categorías y búsqueda | Filtra productos existentes | Productos |
| POS · Añadir producto | Carrito y variantes | Cantidad positiva; precio validado en servidor | Comanda |
| POS · Quitar / cantidad | Modifica borrador | Aún no genera venta | Carrito |
| POS · Elegir destino | Mesa, retiro o delivery | Requiere mesa o datos del cliente según destino | Cuenta y entrega |
| POS · Nota | Texto para cocina | Se guarda con la comanda | Cocina |
| POS · Enviar comanda | Confirmación de envío | Crea pedido mediante RPC; no cobra | Cocina y mapa |
| POS · Pedidos web | Lista de retiros web | Permite gestionar estados y rechazo según flujo | Pedidos |
| POS · Cuenta | Cuenta de mesa | Abre cobro cuando está lista | POS de ventas |
| POS · Turno | Caja/POS | Usa caja existente | Caja |
| POS · Pantalla completa | Cambia presentación | Sin cambios de datos | Interfaz |
| POS · Delivery / Mapa | Dirección y pin | Valida zona y costo en servidor | Tarifas |
| POS · Repartidor | Selección opcional | Asigna usuario activo de la empresa después de crear el pedido | Delivery, push |
| Mapa · Filtros | Todas, ocupadas y búsqueda | Filtra cuentas existentes | Mesas |
| Mapa · Detalle | Comandas y total | Consulta pedidos sin cobro | Cocina |
| Mapa · Añadir comanda | POS con mesa | Crea otro pedido asociado | Cocina |
| Mapa · Ver pre-cuenta | Resumen e impresión | No crea venta | Impresión del navegador |
| Mapa · Cobrar | POS con cuenta | Exige comandas listas y caja válida | Venta, stock |
| Mapa · Mover / combinar | Mesa destino y motivo | Mismo catálogo; registra movimiento | Cuenta, historial |
| Mapa · Cancelar | Motivo y confirmación | Cancela pedidos sin venta | Historial |
| Mapa · Ver QR | Código y enlace | Copiar y descargar código de mesa | Carta pública |
| Cocina · Comenzar | Avanza preparación | Valida permisos y transición | Estación |
| Cocina · Marcar listo | Finaliza estación | La comanda se completa al terminar todas | Cuenta |
| Cocina · Corregir | Productos, cantidades, nota y motivo | Recalcula y redistribuye; registra cambio | Historial |
| Cocina · Cancelar | Motivo obligatorio | Registra cancelación sin venta | Mesa |
| Cocina Pro · Estación | Todas o asignadas | Filtra tareas persistidas | Cocina |
| Cocina Pro · Tamaño / pantalla completa | Controles de presentación | Ajusta lectura | Interfaz |
| Estaciones · Agregar / editar | Nombre, categorías, ubicación, personal e impresora | Evita categorías duplicadas por ubicación; guarda configuración | Distribución |
| Estaciones · Pausar impresión | Casilla | Mantiene tareas visibles y evita impresión | Impresora |
| Estaciones · Probar impresión | Ticket de prueba | Requiere impresora de red y puente activo | Impresión |
| Estaciones · Copiar | Ubicación destino | Copia borrador sin personal ni impresora; requiere guardar | Configuración |
| Estaciones · Eliminar | Quita borrador | Se persiste al guardar | Pedidos futuros |
| Mesas · Añadir / editar | Nombre, grupo, descripción y orden | Valida empresa y grupo | QR |
| Mesas · Grupos | Nombre, ubicación, descripción y orden | Persistencia por empresa | Mapa |
| Mesas · QR / descargar / imprimir | Enlace público | Genera QR de la mesa | Carta |
| Mesas · Desactivar / eliminar | Confirmación según acción | Una mesa ocupada no se desactiva | Cuenta |
| Delivery · Guardar cobertura | Radio y centro o polígono, ubicación, precio y mínimo | Guarda tarifa; el servidor valida el pedido | Catálogo |
| Delivery · Dibujar / limpiar / importar | Puntos, GeoJSON o KML | Valida coordenadas y polígono | Mapa |
| Delivery · Pausar / eliminar | Cambia disponibilidad o borra zona | Requiere permisos de administración | Catálogo |
| Delivery · Habilitar repartidor | Usuario y vehículo | Usuario de la empresa | Entregas |
| Delivery · Asignar | Repartidor | Guarda asignación y solicita aviso push | Mis entregas |
| Delivery · Compartir | Enlace de WhatsApp preparado | El usuario decide enviarlo | Repartidor |
| Delivery · Entregar / cancelar | Datos de cobro o motivo | Usa el flujo de entrega y su historial | Caja |
| Delivery · Facturar | Abre POS | Reutiliza el registro de venta | Caja, inventario |
| Carta · Editar | General, productos, organización, pedidos, pagos y diseño | Guarda catálogo de empresa | Productos |
| Carta · Publicar / QR | Estado, enlace y código | Respeta estado y vencimiento | Pedido público |

## Datos y permisos

- pedidos conserva empresa, mesa, origen, líneas, total, estado, nota y campos de entrega. pedidos_qr_ventas vincula pedidos con ventas.
- pedidos_cocina_estaciones conserva pedido, empresa, estación, líneas, estado y fecha. pedidos_cocina_estaciones_eventos registra transiciones y redistribuciones.
- catalogos_qr_mesas conserva catálogo, token, grupo, descripción y orden. restaurante_grupos_mesas conserva empresa, ubicación, nombre y orden.
- delivery_zonas conserva ubicación, costo, radio, centro, polígono, mínimo y umbral de envío gratis. delivery_repartidores vincula empresa y usuario. pedidos_delivery_eventos registra cambios.
- Las funciones de servidor validan empresa y permiso de POS o administración para operaciones internas. La lectura de estaciones y grupos utiliza RLS. Las políticas reales deben verificarse con usuarios autenticados en Supabase QA.

## Estados y errores

La preparación pasa de pendiente a en_preparacion y completado. Cada estación avanza por separado. Corregir líneas reinicia la preparación y conserva historial. Cancelar exige motivo. Delivery mantiene recibido, preparando, listo, asignado, en_camino, entregado o cancelado según el flujo. La asignación y su retiro validan el usuario en el servidor y reinician la aceptación al cambiar de repartidor. Una asignación fallida después de crear el pedido se recupera desde Delivery y no debe generar un pedido duplicado.

## Verificación visual pendiente

No se obtuvieron medidas de todos los estados ni capturas comparables de todos los modales. El control de Chrome falló al recuperar el estado de accesibilidad. No se puede afirmar coincidencia visual completa. La división de cuenta, liquidaciones y devoluciones requieren investigación de la referencia y pruebas específicas.
