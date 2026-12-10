import 'package:flutter/material.dart';

void main() => runApp(const GdaPosApp());

class GdaPosApp extends StatelessWidget {
  const GdaPosApp({super.key});

  @override
  Widget build(BuildContext context) {
    return MaterialApp(
      debugShowCheckedModeBanner: false,
      title: 'GDA POS',
      theme: ThemeData(
        useMaterial3: true,
        scaffoldBackgroundColor: const Color(0xFFF4F6F8),
        colorScheme: ColorScheme.fromSeed(seedColor: const Color(0xFF16A34A)),
      ),
      home: const PosPage(),
    );
  }
}

class Product {
  final int id;
  final String name;
  final String category;
  final int price;
  final int stock;
  final IconData icon;
  final Color color;

  const Product(this.id, this.name, this.category, this.price, this.stock, this.icon, this.color);
}

class CartItem {
  final Product product;
  int quantity;
  CartItem(this.product, [this.quantity = 1]);
  int get total => product.price * quantity;
}

class PosPage extends StatefulWidget {
  const PosPage({super.key});

  @override
  State<PosPage> createState() => _PosPageState();
}

class _PosPageState extends State<PosPage> {
  static const products = [
    Product(1, 'Café americano', 'Bebidas', 18000, 24, Icons.local_cafe_outlined, Color(0xFFB7795B)),
    Product(2, 'Café con leche', 'Bebidas', 22000, 18, Icons.coffee_outlined, Color(0xFFD2A679)),
    Product(3, 'Jugo de naranja', 'Bebidas', 16000, 32, Icons.local_drink_outlined, Color(0xFFF59E0B)),
    Product(4, 'Agua mineral', 'Bebidas', 8000, 40, Icons.water_drop_outlined, Color(0xFF38BDF8)),
    Product(5, 'Sándwich mixto', 'Comidas', 28000, 12, Icons.lunch_dining_outlined, Color(0xFFE7A977)),
    Product(6, 'Hamburguesa', 'Comidas', 42000, 15, Icons.fastfood_outlined, Color(0xFFB45309)),
    Product(7, 'Ensalada fresca', 'Comidas', 35000, 9, Icons.eco_outlined, Color(0xFF65A30D)),
    Product(8, 'Empanada', 'Snacks', 9000, 28, Icons.bakery_dining_outlined, Color(0xFFFBBF24)),
    Product(9, 'Medialuna', 'Snacks', 7000, 20, Icons.breakfast_dining_outlined, Color(0xFFD97706)),
    Product(10, 'Galletas', 'Snacks', 12000, 22, Icons.cookie_outlined, Color(0xFFA16207)),
  ];

  final cart = <CartItem>[];
  String search = '';
  String category = 'Todos';

  int get subtotal => cart.fold(0, (sum, item) => sum + item.total);

  String gs(int value) {
    final text = value.toString();
    final buffer = StringBuffer();
    for (var i = 0; i < text.length; i++) {
      if (i > 0 && (text.length - i) % 3 == 0) buffer.write('.');
      buffer.write(text[i]);
    }
    return 'Gs $buffer';
  }

  void addProduct(Product product) {
    setState(() {
      final index = cart.indexWhere((item) => item.product.id == product.id);
      if (index >= 0) {
        cart[index].quantity++;
      } else {
        cart.add(CartItem(product));
      }
    });
  }

  void changeQuantity(CartItem item, int delta) {
    setState(() {
      item.quantity += delta;
      if (item.quantity <= 0) cart.remove(item);
    });
  }

  @override
  Widget build(BuildContext context) {
    final size = MediaQuery.sizeOf(context);
    final compact = size.width < 760;
    final categories = ['Todos', 'Bebidas', 'Comidas', 'Snacks'];
    final filtered = products.where((p) =>
        (category == 'Todos' || p.category == category) &&
        p.name.toLowerCase().contains(search.toLowerCase())).toList();

    return Scaffold(
      body: Row(
        children: [
          if (!compact) _SideNavigation(),
          Expanded(
            child: Column(
              children: [
                _TopBar(compact: compact),
                Expanded(
                  child: Row(
                    children: [
                      Expanded(
                        child: Padding(
                          padding: EdgeInsets.fromLTRB(compact ? 16 : 24, 16, compact ? 16 : 12, 16),
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Text('Nueva venta',
                                  style: Theme.of(context).textTheme.headlineSmall?.copyWith(
                                      fontWeight: FontWeight.w800, letterSpacing: -0.5)),
                              const SizedBox(height: 14),
                              TextField(
                                onChanged: (value) => setState(() => search = value),
                                decoration: InputDecoration(
                                  hintText: 'Buscar producto o código',
                                  prefixIcon: const Icon(Icons.search),
                                  filled: true,
                                  fillColor: Colors.white,
                                  border: OutlineInputBorder(
                                      borderRadius: BorderRadius.circular(12),
                                      borderSide: BorderSide(color: Colors.grey.shade200)),
                                  enabledBorder: OutlineInputBorder(
                                      borderRadius: BorderRadius.circular(12),
                                      borderSide: BorderSide(color: Colors.grey.shade200)),
                                ),
                              ),
                              const SizedBox(height: 12),
                              SingleChildScrollView(
                                scrollDirection: Axis.horizontal,
                                child: Row(
                                  children: categories.map((item) {
                                    final selected = item == category;
                                    return Padding(
                                      padding: const EdgeInsets.only(right: 8),
                                      child: ChoiceChip(
                                        label: Text(item),
                                        selected: selected,
                                        onSelected: (_) => setState(() => category = item),
                                        selectedColor: const Color(0xFFDCFCE7),
                                        side: BorderSide(
                                            color: selected ? const Color(0xFF16A34A) : Colors.grey.shade300),
                                        showCheckmark: false,
                                      ),
                                    );
                                  }).toList(),
                                ),
                              ),
                              const SizedBox(height: 12),
                              Expanded(
                                child: GridView.builder(
                                  gridDelegate: SliverGridDelegateWithFixedCrossAxisCount(
                                    crossAxisCount: size.width >= 1450 ? 4 : size.width >= 1050 ? 3 : 2,
                                    mainAxisSpacing: 10,
                                    crossAxisSpacing: 10,
                                    childAspectRatio: compact ? 1.05 : 1.18,
                                  ),
                                  itemCount: filtered.length,
                                  itemBuilder: (_, index) {
                                    final product = filtered[index];
                                    return _ProductCard(
                                        product: product, price: gs(product.price), onTap: () => addProduct(product));
                                  },
                                ),
                              ),
                            ],
                          ),
                        ),
                      ),
                      if (!compact) _CartPanel(
                        cart: cart,
                        subtotal: gs(subtotal),
                        onMinus: (item) => changeQuantity(item, -1),
                        onPlus: (item) => changeQuantity(item, 1),
                        onClear: () => setState(cart.clear),
                        onCheckout: cart.isEmpty ? null : () => checkout(context),
                      ),
                    ],
                  ),
                ),
              ],
            ),
          ),
        ],
      ),
      floatingActionButton: compact && cart.isNotEmpty
          ? FloatingActionButton.extended(
              onPressed: () => showMobileCart(context),
              icon: const Icon(Icons.shopping_cart_outlined),
              label: Text('${cart.fold<int>(0, (sum, item) => sum + item.quantity)} · ${gs(subtotal)}'),
            )
          : null,
    );
  }

  void showMobileCart(BuildContext context) {
    showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      backgroundColor: Colors.white,
      shape: const RoundedRectangleBorder(
          borderRadius: BorderRadius.vertical(top: Radius.circular(20))),
      builder: (_) => StatefulBuilder(
        builder: (sheetContext, setSheetState) => SizedBox(
          height: MediaQuery.sizeOf(context).height * 0.78,
          child: _CartPanel(
            cart: cart,
            subtotal: gs(subtotal),
            onMinus: (item) {
              changeQuantity(item, -1);
              setSheetState(() {});
            },
            onPlus: (item) {
              changeQuantity(item, 1);
              setSheetState(() {});
            },
            onClear: () {
              setState(cart.clear);
              setSheetState(() {});
            },
            onCheckout: cart.isEmpty
                ? null
                : () {
                    Navigator.pop(sheetContext);
                    checkout(context);
                  },
          ),
        ),
      ),
    );
  }

  Future<void> checkout(BuildContext context) async {
    final messenger = ScaffoldMessenger.of(context);
    final paid = await showModalBottomSheet<bool>(
      context: context,
      isScrollControlled: true,
      builder: (_) => CheckoutSheet(total: subtotal, formatGs: gs),
    );
    if (paid == true && mounted) {
      setState(cart.clear);
      messenger.showSnackBar(const SnackBar(content: Text('Venta registrada')));
    }
  }
}

class _TopBar extends StatelessWidget {
  final bool compact;
  const _TopBar({required this.compact});

  @override
  Widget build(BuildContext context) {
    return Container(
      height: 68,
      padding: EdgeInsets.symmetric(horizontal: compact ? 16 : 24),
      decoration: BoxDecoration(
          color: Colors.white, border: Border(bottom: BorderSide(color: Colors.grey.shade200))),
      child: Row(children: [
        if (compact) const Padding(
          padding: EdgeInsets.only(right: 10),
          child: Icon(Icons.point_of_sale, color: Color(0xFF16A34A)),
        ),
        const Expanded(child: Column(
          mainAxisAlignment: MainAxisAlignment.center,
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text('Caja principal', style: TextStyle(fontWeight: FontWeight.w800, fontSize: 15)),
            Text('Turno abierto', style: TextStyle(color: Color(0xFF16A34A), fontSize: 12)),
          ],
        )),
        IconButton(onPressed: () {}, icon: const Icon(Icons.notifications_none)),
        const SizedBox(width: 4),
        const CircleAvatar(
          radius: 17,
          backgroundColor: Color(0xFFDCFCE7),
          child: Text('MG', style: TextStyle(color: Color(0xFF166534), fontWeight: FontWeight.w800)),
        ),
      ]),
    );
  }
}

class _SideNavigation extends StatelessWidget {
  @override
  Widget build(BuildContext context) {
    return Container(
      width: 86,
      color: const Color(0xFF10261A),
      child: const Column(children: [
        SizedBox(height: 18),
        SizedBox(
          width: 46,
          height: 46,
          child: DecoratedBox(
            decoration: BoxDecoration(color: Color(0xFF16A34A), borderRadius: BorderRadius.all(Radius.circular(13))),
            child: Icon(Icons.point_of_sale, color: Colors.white),
          ),
        ),
        SizedBox(height: 28),
        _NavButton(icon: Icons.grid_view_rounded, label: 'Inicio', active: true),
        _NavButton(icon: Icons.receipt_long_outlined, label: 'Ventas'),
        _NavButton(icon: Icons.inventory_2_outlined, label: 'Stock'),
        _NavButton(icon: Icons.people_outline, label: 'Clientes'),
        Spacer(),
        _NavButton(icon: Icons.settings_outlined, label: 'Ajustes'),
        SizedBox(height: 14),
      ]),
    );
  }
}

class _NavButton extends StatelessWidget {
  final IconData icon;
  final String label;
  final bool active;
  const _NavButton({required this.icon, required this.label, this.active = false});

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: 5),
      child: SizedBox(
        width: 70,
        child: Column(mainAxisSize: MainAxisSize.min, children: [
          Container(
            width: 48,
            height: 42,
            decoration: BoxDecoration(
              color: active ? const Color(0xFF16A34A) : Colors.transparent,
              borderRadius: BorderRadius.circular(10),
            ),
            child: Icon(icon, color: active ? Colors.white : const Color(0xFFA7C4B2), size: 21),
          ),
          const SizedBox(height: 3),
          Text(label, style: TextStyle(
              color: active ? Colors.white : const Color(0xFFA7C4B2), fontSize: 10)),
        ]),
      ),
    );
  }
}

class _ProductCard extends StatelessWidget {
  final Product product;
  final String price;
  final VoidCallback onTap;
  const _ProductCard({required this.product, required this.price, required this.onTap});

  @override
  Widget build(BuildContext context) {
    return Material(
      color: Colors.white,
      borderRadius: BorderRadius.circular(14),
      child: InkWell(
        onTap: onTap,
        borderRadius: BorderRadius.circular(14),
        child: Container(
          decoration: BoxDecoration(
              borderRadius: BorderRadius.circular(14),
              border: Border.all(color: Colors.grey.shade200)),
          padding: const EdgeInsets.all(12),
          child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Expanded(
              child: Container(
                width: double.infinity,
                decoration: BoxDecoration(
                    color: product.color.withValues(alpha: 0.16),
                    borderRadius: BorderRadius.circular(10)),
                child: Icon(product.icon, color: product.color, size: 34),
              ),
            ),
            const SizedBox(height: 8),
            Text(product.name,
                maxLines: 1,
                overflow: TextOverflow.ellipsis,
                style: const TextStyle(fontWeight: FontWeight.w800)),
            const SizedBox(height: 3),
            FittedBox(
              fit: BoxFit.scaleDown,
              alignment: Alignment.centerLeft,
              child: Row(children: [
                Text(price,
                    style: const TextStyle(
                        color: Color(0xFF16A34A),
                        fontWeight: FontWeight.w800,
                        fontSize: 13)),
                const SizedBox(width: 12),
                Text('${product.stock} uds',
                    style: TextStyle(color: Colors.grey.shade500, fontSize: 11)),
              ]),
            ),
          ]),
        ),
      ),
    );
  }
}

class _CartPanel extends StatelessWidget {
  final List<CartItem> cart;
  final String subtotal;
  final void Function(CartItem) onMinus;
  final void Function(CartItem) onPlus;
  final VoidCallback onClear;
  final VoidCallback? onCheckout;

  const _CartPanel({
    required this.cart,
    required this.subtotal,
    required this.onMinus,
    required this.onPlus,
    required this.onClear,
    required this.onCheckout,
  });

  @override
  Widget build(BuildContext context) {
    return Container(
      width: MediaQuery.sizeOf(context).width < 760 ? double.infinity : 340,
      decoration: BoxDecoration(
        color: Colors.white,
        border: MediaQuery.sizeOf(context).width < 760
            ? null
            : Border(left: BorderSide(color: Colors.grey.shade200)),
      ),
      child: Column(children: [
        Padding(
          padding: const EdgeInsets.fromLTRB(20, 16, 12, 10),
          child: Row(children: [
            const Expanded(
                child: Text('Pedido',
                    style: TextStyle(fontSize: 18, fontWeight: FontWeight.w800))),
            TextButton(onPressed: cart.isEmpty ? null : onClear, child: const Text('Vaciar')),
          ]),
        ),
        const Divider(height: 1),
        Expanded(
          child: cart.isEmpty
              ? const Center(
                  child: Column(mainAxisSize: MainAxisSize.min, children: [
                    Icon(Icons.shopping_basket_outlined,
                        size: 48, color: Color(0xFFCBD5E1)),
                    SizedBox(height: 10),
                    Text('El pedido está vacío',
                        style: TextStyle(color: Color(0xFF64748B))),
                  ]),
                )
              : ListView.separated(
                  padding: const EdgeInsets.all(14),
                  itemCount: cart.length,
                  separatorBuilder: (_, __) => const Divider(height: 18),
                  itemBuilder: (_, index) {
                    final item = cart[index];
                    return Row(children: [
                      Container(
                        width: 44,
                        height: 44,
                        decoration: BoxDecoration(
                            color: item.product.color.withValues(alpha: 0.16),
                            borderRadius: BorderRadius.circular(9)),
                        child: Icon(Icons.shopping_bag_outlined, color: item.product.color),
                      ),
                      const SizedBox(width: 10),
                      Expanded(
                        child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Text(item.product.name,
                                  maxLines: 1,
                                  overflow: TextOverflow.ellipsis,
                                  style: const TextStyle(fontWeight: FontWeight.w700)),
                              Text('Gs ${item.total}',
                                  style: const TextStyle(
                                      color: Color(0xFF16A34A),
                                      fontWeight: FontWeight.w700,
                                      fontSize: 12)),
                            ]),
                      ),
                      _QuantityControl(item: item, onMinus: onMinus, onPlus: onPlus),
                    ]);
                  },
                ),
        ),
        Container(
          padding: const EdgeInsets.fromLTRB(20, 12, 20, 20),
          decoration: BoxDecoration(
              border: Border(top: BorderSide(color: Colors.grey.shade200)),
              color: Colors.white),
          child: Column(children: [
            Row(mainAxisAlignment: MainAxisAlignment.spaceBetween, children: [
              const Text('Total',
                  style: TextStyle(fontWeight: FontWeight.w800, fontSize: 16)),
              Text(subtotal,
                  style: const TextStyle(fontWeight: FontWeight.w900, fontSize: 20)),
            ]),
            const SizedBox(height: 12),
            SizedBox(
              width: double.infinity,
              height: 52,
              child: FilledButton(
                onPressed: onCheckout,
                style: FilledButton.styleFrom(
                  backgroundColor: const Color(0xFF16A34A),
                  shape: RoundedRectangleBorder(
                      borderRadius: BorderRadius.circular(12)),
                ),
                child: const Text('Cobrar',
                    style: TextStyle(fontSize: 16, fontWeight: FontWeight.w800)),
              ),
            ),
          ]),
        ),
      ]),
    );
  }
}

class _QuantityControl extends StatelessWidget {
  final CartItem item;
  final void Function(CartItem) onMinus;
  final void Function(CartItem) onPlus;
  const _QuantityControl(
      {required this.item, required this.onMinus, required this.onPlus});

  @override
  Widget build(BuildContext context) {
    return Container(
      height: 36,
      decoration: BoxDecoration(
          border: Border.all(color: Colors.grey.shade300),
          borderRadius: BorderRadius.circular(9)),
      child: Row(mainAxisSize: MainAxisSize.min, children: [
        IconButton(
            onPressed: () => onMinus(item),
            icon: const Icon(Icons.remove, size: 16),
            constraints: const BoxConstraints.tightFor(width: 32, height: 34)),
        Text('${item.quantity}', style: const TextStyle(fontWeight: FontWeight.w800)),
        IconButton(
            onPressed: () => onPlus(item),
            icon: const Icon(Icons.add, size: 16),
            constraints: const BoxConstraints.tightFor(width: 32, height: 34)),
      ]),
    );
  }
}

class CheckoutSheet extends StatefulWidget {
  final int total;
  final String Function(int) formatGs;
  const CheckoutSheet({super.key, required this.total, required this.formatGs});

  @override
  State<CheckoutSheet> createState() => _CheckoutSheetState();
}

class _CheckoutSheetState extends State<CheckoutSheet> {
  String method = 'Efectivo';

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: EdgeInsets.only(bottom: MediaQuery.viewInsetsOf(context).bottom),
      child: Container(
        constraints: const BoxConstraints(maxHeight: 520),
        padding: const EdgeInsets.fromLTRB(20, 12, 20, 20),
        child: Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.start, children: [
          Center(child: Container(
              width: 42,
              height: 4,
              decoration: BoxDecoration(
                  color: Colors.grey.shade300,
                  borderRadius: BorderRadius.circular(4)))),
          const SizedBox(height: 16),
          const Text('Cobrar venta',
              style: TextStyle(fontSize: 20, fontWeight: FontWeight.w900)),
          const SizedBox(height: 16),
          Container(
            width: double.infinity,
            padding: const EdgeInsets.all(16),
            decoration: BoxDecoration(
                color: const Color(0xFFECFDF3),
                borderRadius: BorderRadius.circular(12)),
            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              const Text('Total a cobrar',
                  style: TextStyle(color: Color(0xFF166534))),
              Text(widget.formatGs(widget.total),
                  style: const TextStyle(
                      fontSize: 28,
                      fontWeight: FontWeight.w900,
                      color: Color(0xFF166534))),
            ]),
          ),
          const SizedBox(height: 14),
          SegmentedButton<String>(
            segments: const [
              ButtonSegment(value: 'Efectivo', label: Text('Efectivo'), icon: Icon(Icons.payments_outlined)),
              ButtonSegment(value: 'Tarjeta', label: Text('Tarjeta'), icon: Icon(Icons.credit_card)),
              ButtonSegment(value: 'Transferencia', label: Text('Transferencia'), icon: Icon(Icons.account_balance)),
            ],
            selected: {method},
            showSelectedIcon: false,
            onSelectionChanged: (value) => setState(() => method = value.first),
          ),
          const SizedBox(height: 16),
          SizedBox(
            width: double.infinity,
            height: 52,
            child: FilledButton(
              onPressed: () => Navigator.pop(context, true),
              style: FilledButton.styleFrom(
                  backgroundColor: const Color(0xFF16A34A),
                  shape: RoundedRectangleBorder(
                      borderRadius: BorderRadius.circular(12))),
              child: const Text('Confirmar cobro',
                  style: TextStyle(fontWeight: FontWeight.w800)),
            ),
          ),
        ]),
      ),
    );
  }
}
