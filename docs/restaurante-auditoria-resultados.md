# Restaurante en PyPos — informe de implementación y verificación

## Alcance y evidencia

La referencia es CDEpos Restaurante en Micdepos, dentro de la sesión de G.D.A. Repuestos y Servicios. Se inspeccionó visualmente y mediante el árbol accesible del navegador lo que la sesión permitió. Ya se había confirmado el selector de destino y el formulario de delivery del POS. En la inspección más reciente se confirmaron la cabecera, las siete pestañas de operación y la vista Turno/Caja. Al intentar abrir Órdenes, Chrome dejó de capturar la ventana con «could not capture accessibility state for browser window 66664». No se completó la inspección de cada botón, menú, modal ni estado.

No se inspeccionó el código ni la base privada de Micdepos. Los efectos internos de sus acciones no se infieren como hechos. Las pruebas que modifican datos se ejecutaron en PostgreSQL local desechable con datos ficticios. No se realizaron cobros de producción ni se publicaron cambios en Vercel o Supabase.

## Evidencia de la última inspección de referencia

- Cabecera visible: marca CDEpos, etiqueta Restaurante, nombre del negocio, Nuevo pedido, Gastos, Repartidores, Catálogo, Delivery, hora y Pantalla completa. Se confirmó presencia y orden aproximado; no se midieron dimensiones en una captura comparable.
- Navegación visible: Mesas, Órdenes, Pedidos web, Comanda, Cocina, Cuenta y Turno. La navegación se observó, pero no se pudo abrir cada elemento en esta inspección.
- Cuenta: se observó el panel con búsqueda por mesa/cliente/número de orden, filtros «Todas» y «Por cobrar», y una cuenta de mesa visible. El panel de detalle pide elegir una cuenta y muestra que para cobrar se necesita caja abierta. No se seleccionó ni modificó la cuenta.
- Turno/Caja: la pantalla mostró «No hay una caja abierta en este turno» y enlaces de Actualizar, Cajas y Abrir caja, junto con cierres anteriores. No se abrió una caja ni se inició una operación financiera.
- Bloqueo concreto: al seleccionar Órdenes, Chrome devolvió «could not capture accessibility state for browser window 66664»; tampoco respondió a la captura directa. En un intento anterior Chrome solo entregó la vista local de PyPos (`localhost:3000/restaurante/pedidos`) y el inventario del control no expuso un navegador conectado. Los flujos restantes de referencia necesitan una sesión del navegador que mantenga la captura accesible o capturas legibles de cada pantalla.

## Cobertura del prompt de reconstrucción

| Elemento pedido | Referencia investigada | PyPos en código | Prueba disponible / pendiente |
|---|---|---|---|
| Cabecera y accesos principales | Visibilidad y orden aproximado confirmados; estados de cada botón pendientes | Nuevo pedido, Gastos, Repartidores, Catálogo, Delivery, reloj y pantalla completa con rutas/acciones | Build y revisión de código; clics autenticados de cada acceso pendientes |
| Mesas | Pestaña visible; operaciones internas no inspeccionadas en esta sesión | Mapa, detalle, búsqueda/filtros, QR, pre-cuenta, mover, combinar y cobro | SQL local para mover/combinar; navegador y roles reales pendientes |
| Órdenes | Pestaña visible; abrir bloqueado por captura de Chrome | Lista, búsqueda, estados, corrección, cancelación e historial | SQL local para corrección/cancelación; referencia y permisos reales pendientes |
| Pedidos web | Pestaña visible; pantallas y acciones no inspeccionadas en esta sesión | Cola de retiros con aceptar/rechazar; delivery se gestiona en su módulo separado | Código/build; circuito autenticado de navegador pendiente |
| Comanda / Nuevo pedido | Selector de destino mesa/retiro/delivery y formulario delivery observados en inspección anterior | Carrito, variantes, notas, destino, envío a cocina y asignación opcional | Pruebas SQL locales de pedido; validación visual y de todos los estados pendiente |
| Cocina | Pestaña visible; estados internos de referencia no inspeccionados en esta sesión | Cola y tareas por estación; cocina Pro permite iniciar/finalizar y refleja tareas listas | SQL local de estaciones/flujo; navegador concurrente e impresión física pendientes |
| Cuenta | Lista, búsqueda, filtros «Todas/Por cobrar» y bloqueo de cobro sin caja abierta observados; división y pagos parciales sin verificar | Agrupa pedidos de mesa y abre el POS existente al estar lista | Cobro vinculado probado en SQL aislado; no se probó cobro real ni división |
| Turno / Caja | Vacío observado: no había caja abierta; Actualizar, Cajas y Abrir caja visibles | Se reutiliza el POS/caja central de PyPos | No se abrió caja ni se confirmó cobro; requiere prueba en entorno QA aislado |
| Gastos | Botón visible; formulario/estados de referencia pendientes | Ruta al módulo general `/gastos` | Integración por ruta; prueba de ida y vuelta/caja pendiente |
| Repartidores | Botón visible; CRUD y disponibilidad de referencia pendientes | Configuración de reparto y asignación desde POS/Delivery | SQL local para asignación/permisos; push de dispositivo y liquidación pendientes |
| Catálogo | Botón visible; editor/público de referencia pendientes | Ruta al módulo de catálogos QR existente | SQL de creación de pedido; publicación y edición autenticadas pendientes |
| Delivery | Botón visible; flujo completo de referencia pendiente | Ruta directa añadida a `/restaurante/delivery`; zona, cola, estados, reparto y entrega existentes | Build/código; navegador y notificaciones desplegadas pendientes |
| Pantalla completa | Botón visible; comportamiento de la referencia pendiente | Usa Fullscreen API y conserva el flujo | Revisión de código; interacción de navegador pendiente |

La fila «PyPos en código» indica existencia de implementación, no equivalencia completa ni validación en producción.

## Matriz de aceptación

| Función de referencia | Comportamiento observado | PyPos | Prueba y diferencias |
|---|---|---|---|
| POS Restaurante | Destino mesa, llevar o delivery; menú, servicios, búsqueda, comanda y cuenta | IMPLEMENTADA CON DIFERENCIAS | Compila. Flujo SQL de mesa probado. Faltan comparación visual completa y prueba autenticada de todos los controles. |
| Mapa de mesas | Filtros, detalle, comandas, pre-cuenta y cobro | IMPLEMENTADA CON DIFERENCIAS | Movimiento y combinación probados en SQL. Se agregó pre-cuenta imprimible. Comensales pendientes de definir y verificar su persistencia. |
| Pedidos en cocina | Conteos, filtros, editar, cancelar y preparar | IMPLEMENTADA CON DIFERENCIAS | Corrección y cancelación verificadas en SQL. Interacciones en navegador y permisos reales pendientes. |
| Cocina Pro | Estaciones, tamaño de texto y pantalla completa | IMPLEMENTADA CON DIFERENCIAS | Estados por estación persistidos y probados. Comparación visual y concurrencia en navegador pendientes. |
| Estaciones de cocina | Ubicación, personal, impresora, descripción, pausa, probar y copiar | IMPLEMENTADA CON DIFERENCIAS | Configuración y distribución por ubicación implementadas. Pruebas SQL y de planificación de impresión superadas. Impresión física pendiente. Personal es una preferencia de vista. |
| Mesas y grupos | Alta, edición, grupo, QR, impresión y orden | IMPLEMENTADA CON DIFERENCIAS | Grupos y protección de mesa ocupada probados en SQL. QR y formulario requieren verificación visual autenticada. |
| Zonas de delivery | Radio, polígonos, importación, mínimo, envío gratis y sucursal | IMPLEMENTADA Y VERIFICADA en SQL y utilidades | Pruebas de solapamiento, mínimo, envío gratis y total en PostgreSQL local. La selección prioriza radio y luego polígonos. Mapa visual pendiente. |
| Repartidores | Habilitar, asignar, entregar y avisar | IMPLEMENTADA CON DIFERENCIAS | Asignación y rechazo de usuario sin permiso probados en SQL. Push depende de función desplegada y permiso del dispositivo. Liquidación equivalente a la referencia pendiente. |
| Carta online | Catálogos, productos, grupos, diseño, pedidos y QR | IMPLEMENTADA CON DIFERENCIAS | Creación de pedido probada en SQL. Editor, publicación y personalización en navegador pendientes de comparación completa. |
| Caja, venta e inventario | Cobro y registro de operación | IMPLEMENTADA Y VERIFICADA en SQL aislado | El flujo local comprueba venta vinculada a caja, stock y rechazo de doble cobro con productos simples. Facturación electrónica, caja física y reportes en navegador pendientes. |
| División de cuenta | No se verificó el comportamiento original | NO SE PUDO VERIFICAR EN EL ORIGINAL | No se creó un contrato de cobro parcial sin conocer sus reglas. |
| Devoluciones de venta | No se verificó el flujo original | PENDIENTE | Usar el flujo existente de devoluciones de PyPos después de verificar la relación con la cuenta. |

## Pruebas realizadas

- Compilación Vite de producción.
- Pruebas Node de planificación de tickets, validación GeoJSON, mínimo, envío gratis y compatibilidad de listado.
- En esta revisión: `node --test tests/restauranteComanda.test.js tests/restauranteImpresion.test.js tests/zonasDelivery.test.js` terminó con 8 pruebas aprobadas y ninguna fallida. `npm run build` terminó correctamente. Browserslist avisó que la base `caniuse-lite` tiene seis meses; no bloqueó la compilación.
- PostgreSQL local desechable. Creación de comandas, preparación, cobro único, caja asociada, stock, corrección, cancelación y movimiento.
- Grupos de mesa, rechazo de grupo ajeno y protección de mesa ocupada.
- Distribución de estaciones por ubicación, con estación general de respaldo.
- Delivery con polígonos superpuestos, pedido mínimo, envío gratis, tarifa y asignación con rechazo de usuario sin permiso.

Los fixtures simulan autenticación, permisos y Storage. La instancia local disponible es PostgreSQL 10 y para una migración previa de delivery se usó una copia temporal que reemplaza EXECUTE FUNCTION por EXECUTE PROCEDURE. Supabase usa su propio entorno. No se certificaron RLS real, Realtime, notificaciones push, terminales físicas ni factura electrónica.

## Aplicación en un entorno de pruebas

Las migraciones nuevas requieren las migraciones existentes de pedidos QR, mesas, cobro, variantes y delivery. En una instalación que ya tenga esas dependencias, aplicar en orden:

1. database/migration_restaurante_cocina_estaciones.sql
2. database/migration_restaurante_grupos_mesas.sql
3. database/migration_restaurante_delivery_poligonos.sql

La tercera requiere migration_restaurante_delivery_operacion_segura.sql, migration_delivery_tarifas_radiales.sql y migration_delivery_pago_catalogo.sql. Conservar la versión anterior del esquema y probar primero en QA. Después desplegar el frontend y verificar con dos usuarios de la misma empresa y uno de otra. No ejecutar los archivos tests/*.sql en producción.

## Criterios todavía abiertos

- Abrir ambas aplicaciones con la misma resolución y comparar capturas de cada modal, estado vacío, error y pantalla móvil.
- Probar el circuito completo con roles reales en QA, incluyendo pedido desde el QR, aviso al repartidor, entrega, caja, factura y reportes.
- Verificar la impresión con el puente y una impresora de red.
- Inspeccionar el flujo de división de cuenta, liquidación y devolución en la referencia antes de definir equivalencias.
- Retomar CDEpos desde una pestaña con captura accesible, empezando por Órdenes, y explorar cada botón/formulario antes de actualizar la matriz de referencia.
