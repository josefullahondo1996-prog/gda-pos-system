# Comparación visual de Restaurante

## Referencia observada
Se revisaron las pantallas de POS Restaurante, Mapa de Mesas, Pedidos en Cocina, Cocina Pro, Estaciones, Mesas, Delivery y Carta Online en Micdepos.

La inspección de esta sesión confirmó en la cabecera de CDEpos los accesos Nuevo pedido, Gastos, Repartidores, Catálogo y Delivery; también confirmó las pestañas Mesas, Órdenes, Pedidos web, Comanda, Cocina, Cuenta y Turno. En Cuenta se observó búsqueda, filtros «Todas/Por cobrar» y el requisito de abrir caja para cobrar. La vista Turno mostró que no había una caja abierta. No se pudieron capturar pantallas comparables de estos módulos en esta revisión: al abrir Órdenes, el navegador devolvió un error de captura del árbol accesible. Los nombres y la presencia de controles no prueban los flujos internos.

## Ajustes en PyPos
- POS oscuro con navegación compacta, selección azul, búsqueda y categorías horizontales, tarjetas de producto compactas y panel de comanda lateral.
- Encabezados administrativos compactos, filtros y tarjetas de mesa agrupados, detalle lateral adaptable.
- Estaciones en tabla con búsqueda, exportación CSV y Excel, impresión o PDF mediante el diálogo del navegador y edición en ventana.
- Menú lateral con configuración desplegable, mesas y grupos con tablas compactas, catálogo con encabezado y panel propios.
- Cocina Pro usa una barra oscura horizontal con filtros por estación, contador de comandas, hora de actualización, reloj, control de tamaño de texto y pantalla completa.
- Cocina Pro muestra comandas individuales en tarjetas compactas, con mesa/destino, estación, KOT, antigüedad, artículos, avance de preparación y acceso a corrección/cancelación. El botón de impresión usa la ruta ESC/POS existente; las opciones de impresora y de impresión automática quedan desplegadas bajo la barra.
- La cola conserva los estados existentes: entrantes y en preparación aparecen bajo “En preparación”; las comandas terminadas se muestran en “Listos”.
- La cabecera del POS ahora incluye un acceso directo «Delivery» tanto en escritorio como en el menú compacto; abre la ruta existente de pedidos de delivery. Esta adición cubre un acceso que aparecía en la cabecera de referencia y faltaba en el POS.
- En Cuenta, el filtro equivalente ahora usa el texto «Por cobrar», como en CDEpos. Se conserva el mismo valor de filtro y la misma lógica de elegibilidad para cobro.

## Alcance de la verificación
Se conservan los flujos existentes y la identificación de PyPos. Las dimensiones son aproximaciones a las pantallas observadas y se adaptan al ancho disponible. La comprobación visual final de Cocina Pro en Chrome queda pendiente porque la sesión activa mostró “Acceso restringido”; no se afirma fidelidad píxel a píxel. En la revisión actual, la captura del navegador también falló al abrir Órdenes. No se aplicaron migraciones ni se publicaron cambios.

