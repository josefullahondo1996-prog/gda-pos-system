export const administraStockProducto = (producto) => producto?.administra_stock !== false;

export const stockExcedido = (producto, cantidad, disponible) => {
  if (!administraStockProducto(producto)) return false;
  const stock = Number(disponible);
  return Number.isFinite(stock) && Number(cantidad) > stock;
};
