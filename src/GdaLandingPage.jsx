import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight, BarChart3, Boxes, Check, ChevronDown, ChevronLeft, ChevronRight, CircleDollarSign, ClipboardCheck,
  Factory, Menu, Package, ShoppingCart, Smartphone, Store, Truck, Users, Wallet, X,
} from 'lucide-react';
import './GdaLandingPage.css';

const modules = [
  { icon: ShoppingCart, title: 'Punto de venta', text: 'Armá el carrito, buscá productos y registrá cobros desde una pantalla rápida para caja.', tags: ['Ventas', 'Cobros', 'Ticket'] },
  { icon: Wallet, title: 'Caja y rendición', text: 'Abrí la caja por turno, registrá movimientos y revisá el cierre con sus medios de pago.', tags: ['Apertura', 'Movimientos', 'Cierre'] },
  { icon: Package, title: 'Productos e inventario', text: 'Mantené catálogo, precios, categorías y existencias conectados con las operaciones.', tags: ['Productos', 'Stock', 'Códigos'] },
  { icon: Boxes, title: 'Compras y proveedores', text: 'Organizá compras y proveedores con información centralizada para el negocio.', tags: ['Compras', 'Costos', 'Proveedores'] },
  { icon: Users, title: 'Clientes', text: 'Consultá clientes, grupos y la información asociada a tus ventas.', tags: ['Clientes', 'Grupos', 'Historial'] },
  { icon: BarChart3, title: 'Informes', text: 'Revisá ventas, caja, productos y actividad desde módulos de informes.', tags: ['Ventas', 'Caja', 'Operación'] },
  { icon: Factory, title: 'Fabricación', text: 'Gestioná recetas, órdenes y etapas de producción desde el mismo sistema.', tags: ['Recetas', 'Órdenes', 'Etapas'] },
  { icon: Truck, title: 'Operación conectada', text: 'Sumá cotizaciones, envíos y movimientos de inventario a tu flujo de trabajo.', tags: ['Cotizaciones', 'Envíos', 'Sucursales'] },
];

const moduleSlides = modules.map((module, index) => ({
  ...module,
  image: `/images/landing/modules/${String(index + 1).padStart(2, '0')}-${[
    'punto-de-venta', 'caja-y-rendicion', 'productos-inventario', 'compras-proveedores',
    'clientes', 'informes', 'fabricacion', 'operacion-conectada',
  ][index]}.jpg`,
}));

const faqs = [
  ['¿GDA POS está conectado a una base de datos real?', 'Sí. El sistema usa Supabase para gestionar el acceso y los datos de los negocios. Las operaciones disponibles dependen de los permisos de cada usuario.'],
  ['¿Puedo vender desde el celular?', 'La aplicación móvil de GDA POS permite trabajar desde el teléfono con el catálogo y las funciones que estén habilitadas para tu usuario.'],
  ['¿Cómo se controla la caja?', 'La caja se abre por turno. Mientras está abierta se habilita la venta, y el cierre permite rendir los importes por medio de pago.'],
  ['¿El sistema de escritorio sigue disponible?', 'Sí. Esta página presenta GDA POS; el acceso al sistema abre la aplicación existente y conserva sus módulos de escritorio.'],
];

function ProductPreview() {
  const previewRef = useRef(null);

  const handlePointerMove = (event) => {
    if (!previewRef.current || event.pointerType !== 'mouse') return;
    const bounds = previewRef.current.getBoundingClientRect();
    const x = (event.clientX - bounds.left) / bounds.width - 0.5;
    const y = (event.clientY - bounds.top) / bounds.height - 0.5;
    previewRef.current.style.setProperty('--tilt-x', `${-y * 3}deg`);
    previewRef.current.style.setProperty('--tilt-y', `${x * 4}deg`);
  };

  const resetPointer = () => {
    if (!previewRef.current) return;
    previewRef.current.style.setProperty('--tilt-x', '0deg');
    previewRef.current.style.setProperty('--tilt-y', '0deg');
  };

  return (
    <div ref={previewRef} className="gda-preview" onPointerMove={handlePointerMove} onPointerLeave={resetPointer} aria-label="Vista ilustrativa del panel de GDA POS">
      <div className="gda-preview-top"><div className="gda-dots"><i /><i /><i /></div><span>GDA POS <b>● En línea</b></span><span className="gda-preview-avatar">G</span></div>
      <div className="gda-preview-body">
        <aside className="gda-preview-side"><strong>GDA<span>POS</span></strong><em className="selected"><Store /> Inicio</em><em><ShoppingCart /> Ventas</em><em><Package /> Productos</em><em><Wallet /> Caja</em><em><BarChart3 /> Informes</em><div className="gda-preview-side-bottom">Tu negocio, en control</div></aside>
        <div className="gda-preview-main"><div className="gda-preview-heading"><div><small>VISTA GENERAL</small><h3>Hola, bienvenido</h3><p>Un resumen claro para empezar el día.</p></div><span>Hoy&nbsp;⌄</span></div>
          <div className="gda-kpis"><div><small>Ventas de hoy</small><b>Gs —</b><i>Datos de tu negocio</i></div><div><small>Productos</small><b>Catálogo</b><i>Stock actualizado</i></div><div><small>Estado de caja</small><b className="gda-kpi-open">Control por turno</b><i>Revisá tu caja</i></div></div>
          <div className="gda-preview-lower"><div className="gda-chart"><div><b>Actividad</b><small>Resumen del negocio</small></div><div className="gda-chart-graph"><span /><span /><span /><span /><span /><span /><span /><span /><span /><span /><span /><span /></div><div className="gda-chart-axis"><small>Lun</small><small>Mar</small><small>Mié</small><small>Jue</small><small>Vie</small><small>Sáb</small></div></div><div className="gda-quick"><b>Accesos rápidos</b><div><ShoppingCart /> Punto de venta <ArrowRight /></div><div><ClipboardCheck /> Abrir caja <ArrowRight /></div><div><Smartphone /> App móvil <ArrowRight /></div></div></div>
        </div>
      </div>
      <div className="gda-float-card"><span><Check /></span><div><b>Todo conectado</b><small>Ventas · caja · inventario</small></div></div>
    </div>
  );
}

export default function GdaLandingPage() {
  const [menuOpen, setMenuOpen] = useState(false);
  const [openFaq, setOpenFaq] = useState(0);
  const [activeSlide, setActiveSlide] = useState(0);
  const [scrollProgress, setScrollProgress] = useState(0);
  const carouselPointerStart = useRef(null);
  const moduleScrollRef = useRef(null);
  const moduleStickyRef = useRef(null);

  useEffect(() => {
    const alreadyPageClass = document.body.classList.contains('gda-site-page');
    document.body.classList.add('gda-site-page');
    const revealItems = document.querySelectorAll('.gda-site [data-reveal]');
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let observer;

    if (reducedMotion || !('IntersectionObserver' in window)) {
      revealItems.forEach((item) => item.classList.add('is-visible'));
    } else {
      observer = new IntersectionObserver((entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add('is-visible');
            observer.unobserve(entry.target);
          }
        });
      }, { threshold: 0.12, rootMargin: '0px 0px -35px 0px' });
      revealItems.forEach((item) => observer.observe(item));
    }

    let frame = 0;
    const updateProgress = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const scrollable = document.documentElement.scrollHeight - window.innerHeight;
        setScrollProgress(scrollable > 0 ? Math.min(window.scrollY / scrollable, 1) : 0);
      });
    };
    updateProgress();
    window.addEventListener('scroll', updateProgress, { passive: true });
    window.addEventListener('resize', updateProgress);

    return () => {
      observer?.disconnect();
      cancelAnimationFrame(frame);
      window.removeEventListener('scroll', updateProgress);
      window.removeEventListener('resize', updateProgress);
      if (!alreadyPageClass) document.body.classList.remove('gda-site-page');
    };
  }, []);

  useEffect(() => {
    let frame = 0;
    const updateSlideFromScroll = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const track = moduleScrollRef.current;
        const stickyFrame = moduleStickyRef.current;
        if (!track || !stickyFrame) return;

        const sectionTop = track.getBoundingClientRect().top + window.scrollY;
        const stickyTop = Number.parseFloat(window.getComputedStyle(stickyFrame).top) || 0;
        const scrollRange = Math.max(1, track.offsetHeight - stickyFrame.offsetHeight);
        const progress = Math.max(0, Math.min(1, (window.scrollY - sectionTop + stickyTop) / scrollRange));
        const nextSlide = Math.round(progress * (moduleSlides.length - 1));
        setActiveSlide((current) => current === nextSlide ? current : nextSlide);
      });
    };

    updateSlideFromScroll();
    window.addEventListener('scroll', updateSlideFromScroll, { passive: true });
    window.addEventListener('resize', updateSlideFromScroll);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('scroll', updateSlideFromScroll);
      window.removeEventListener('resize', updateSlideFromScroll);
    };
  }, []);

  const closeMenu = () => setMenuOpen(false);
  const goToSlide = (index) => setActiveSlide((index + moduleSlides.length) % moduleSlides.length);
  const handleCarouselPointerDown = (event) => {
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    carouselPointerStart.current = event.clientX;
    event.currentTarget.setPointerCapture?.(event.pointerId);
  };
  const handleCarouselPointerUp = (event) => {
    if (carouselPointerStart.current === null) return;
    const distance = event.clientX - carouselPointerStart.current;
    carouselPointerStart.current = null;
    if (Math.abs(distance) < 40) return;
    goToSlide(activeSlide + (distance < 0 ? 1 : -1));
  };
  const handleCarouselKeyDown = (event) => {
    if (event.key === 'ArrowRight') {
      event.preventDefault();
      goToSlide(activeSlide + 1);
    } else if (event.key === 'ArrowLeft') {
      event.preventDefault();
      goToSlide(activeSlide - 1);
    }
  };
  return (
    <div className="gda-site">
      <div className="gda-reading-progress" aria-hidden="true"><span style={{ transform: `scaleX(${scrollProgress})` }} /></div>
      <div className="gda-topline"><span><i /> SISTEMA DE GESTIÓN PARA TU NEGOCIO</span><span>Ventas · Caja · Inventario · Reportes</span></div>
      <header className="gda-header">
        <a href="#inicio" className="gda-brand" aria-label="GDA POS inicio"><span className="gda-brand-icon">G</span><span>GDA <b>POS</b><small>GESTIÓN SIMPLE. NEGOCIO EN CONTROL.</small></span></a>
        <button className="gda-menu-toggle" aria-label={menuOpen ? 'Cerrar menú' : 'Abrir menú'} onClick={() => setMenuOpen(!menuOpen)}>{menuOpen ? <X /> : <Menu />}</button>
        <nav className={menuOpen ? 'gda-nav open' : 'gda-nav'}>
          <a href="#soluciones" onClick={closeMenu}>Soluciones <ChevronDown /></a><a href="#modulos" onClick={closeMenu}>Módulos</a><a href="#como-funciona" onClick={closeMenu}>Cómo funciona</a><a href="#faq" onClick={closeMenu}>Preguntas</a>
          <Link className="gda-login-link" to="/login" onClick={closeMenu}>Ingresar <ArrowRight /></Link>
        </nav>
      </header>

      <main>
        <section className="gda-hero" id="inicio"><div className="gda-hero-orb" />
          <div className="gda-hero-copy"><div className="gda-eyebrow"><span>GDA POS</span><i /> UNA SOLA PLATAFORMA</div><h1>Tu negocio,<br /><span>en orden.</span></h1><p className="gda-hero-lead">Vendé, controlá tu caja y mantené tu inventario conectado. GDA POS reúne las herramientas de tu operación en un solo sistema.</p>
            <div className="gda-hero-actions"><Link className="gda-btn-primary" to="/login">Entrar al sistema <ArrowRight /></Link><a className="gda-btn-secondary" href="#modulos">Conocer módulos</a></div>
            <div className="gda-hero-proof"><span><Check /> Acceso por usuario</span><span><Check /> Datos en Supabase</span><span><Check /> Escritorio y móvil</span></div>
          </div><div className="gda-hero-visual"><ProductPreview /></div>
          <div className="gda-hero-bottom"><span>HECHO PARA EL TRABAJO DE TODOS LOS DÍAS</span><div><b>01</b> VENDER <i /> <b>02</b> CONTROLAR <i /> <b>03</b> CRECER</div></div>
        </section>

        <section className="gda-strip" id="soluciones"><div data-reveal><CircleDollarSign /><span><b>Ventas y caja</b><small>Operaciones por turno</small></span></div><div data-reveal><Package /><span><b>Stock conectado</b><small>Productos centralizados</small></span></div><div data-reveal><BarChart3 /><span><b>Información clara</b><small>Informes del negocio</small></span></div><div data-reveal><Smartphone /><span><b>Listo para móvil</b><small>También desde tu celular</small></span></div></section>

        <section className="gda-section gda-modules" id="modulos" data-reveal>
          <div className="gda-section-heading"><div><div className="gda-eyebrow"><i /> HERRAMIENTAS PARA TU OPERACIÓN</div><h2>Todo conectado.<br /><span>Todo bajo control.</span></h2></div><p>Empezá por lo que usás hoy. Tus ventas, caja, productos e informes forman parte del mismo sistema.</p></div>
          <div ref={moduleScrollRef} className="gda-module-scroll-track" style={{ height: `${(moduleSlides.length - 1) * 55 + 85}vh` }}>
            <div ref={moduleStickyRef} className="gda-module-sticky-frame">
              <div className="gda-module-carousel" aria-label="Módulos de GDA POS">
                <div
                  className="gda-module-carousel-stage"
                  role="region"
                  aria-roledescription="carrusel"
                  aria-label="Presentación de los módulos de GDA POS. Usa las flechas, los indicadores o desliza."
                  tabIndex={0}
                  onKeyDown={handleCarouselKeyDown}
                  onPointerDown={handleCarouselPointerDown}
                  onPointerUp={handleCarouselPointerUp}
                  onPointerCancel={() => { carouselPointerStart.current = null; }}
                >
                  <div className="gda-module-carousel-track" style={{ transform: `translateX(-${activeSlide * 100}%)` }}>
                    {moduleSlides.map((slide, index) => (
                      <div
                        className="gda-module-carousel-slide"
                        key={slide.title}
                        role="group"
                        aria-roledescription="diapositiva"
                        aria-label={`${String(index + 1).padStart(2, '0')} de ${moduleSlides.length}: ${slide.title}. ${slide.text} ${slide.tags.join(', ')}.`}
                        aria-hidden={index !== activeSlide}
                      >
                        <img src={slide.image} alt={`${slide.title}: ${slide.text}`} draggable="false" loading={index === activeSlide ? 'eager' : 'lazy'} />
                      </div>
                    ))}
                  </div>
                  <button className="gda-carousel-arrow gda-carousel-prev" type="button" aria-label="Módulo anterior" onClick={() => goToSlide(activeSlide - 1)}><ChevronLeft /></button>
                  <button className="gda-carousel-arrow gda-carousel-next" type="button" aria-label="Módulo siguiente" onClick={() => goToSlide(activeSlide + 1)}><ChevronRight /></button>
                  <span className="gda-carousel-sr-only" aria-live="polite">{String(activeSlide + 1).padStart(2, '0')} de {moduleSlides.length}: {moduleSlides[activeSlide].title}</span>
                </div>
                <div className="gda-module-carousel-controls">
                  <span className="gda-carousel-count">{String(activeSlide + 1).padStart(2, '0')} <i /> {String(moduleSlides.length).padStart(2, '0')}</span>
                  <div className="gda-carousel-dots" aria-label="Elegir módulo">
                    {moduleSlides.map((slide, index) => (
                      <button key={slide.title} type="button" className={index === activeSlide ? 'active' : ''} aria-label={`Ver ${slide.title}`} aria-current={index === activeSlide ? 'true' : undefined} onClick={() => goToSlide(index)} />
                    ))}
                  </div>
                  <span className="gda-carousel-hint">Seguí bajando para cambiar de módulo</span>
                </div>
              </div>
            </div>
          </div>
        </section>

        <section className="gda-workflow" id="como-funciona" data-reveal><div className="gda-workflow-intro"><div className="gda-eyebrow"><i /> UN FLUJO SIMPLE</div><h2>De la apertura<br />al cierre.</h2><p>El equipo trabaja con pasos claros y la información queda en el mismo sistema para que puedas seguir la operación.</p><Link to="/login" className="gda-text-link">Ingresar a GDA POS <ArrowRight /></Link></div><div className="gda-steps"><article><span>01</span><div className="gda-step-icon"><Wallet /></div><h3>Abrí la caja</h3><p>Registrá el fondo inicial y comenzá el turno de trabajo.</p></article><article><span>02</span><div className="gda-step-icon"><ShoppingCart /></div><h3>Registrá tus ventas</h3><p>Buscá productos, armá el pedido y cargá el medio de pago.</p></article><article><span>03</span><div className="gda-step-icon"><ClipboardCheck /></div><h3>Rendí el turno</h3><p>Revisá los importes de caja y completá el cierre con el conteo.</p></article></div></section>

        <section className="gda-why" data-reveal><div className="gda-why-art"><div className="gda-grid-art" /><div className="gda-why-card"><div className="gda-why-card-top"><span>GDA POS</span><i>●</i></div><small>OPERACIÓN DEL NEGOCIO</small><b>Una vista.<br />Más claridad.</b><div className="gda-why-bars"><i /><i /><i /><i /><i /><i /><i /><i /></div><div className="gda-why-labels"><span>VENTAS</span><span>CAJA</span><span>STOCK</span></div></div><div className="gda-why-badge"><Check /> Datos de tu empresa</div></div><div className="gda-why-copy"><div className="gda-eyebrow"><i /> CONTROL DESDE UN MISMO LUGAR</div><h2>Menos pasos.<br /><span>Más visibilidad.</span></h2><p>Cuando la caja y los productos usan la misma información, podés seguir mejor lo que ocurre durante el día.</p><ul><li><Check /> Acceso a funciones según el rol de cada usuario</li><li><Check /> Ventas vinculadas al control de caja</li><li><Check /> Inventario asociado a los productos</li><li><Check /> Interfaz para escritorio y aplicación móvil</li></ul><Link className="gda-btn-primary" to="/login">Acceder a mi negocio <ArrowRight /></Link></div></section>

        <section className="gda-mobile-section" data-reveal><div className="gda-mobile-copy"><div className="gda-eyebrow"><i /> GDA POS EN TU CELULAR</div><h2>Tu operación<br /><span>te acompaña.</span></h2><p>Accedé a las funciones móviles de GDA POS desde el teléfono. Usá tus credenciales y trabajá con los datos de tu negocio.</p><div className="gda-mobile-points"><span><Check /> Punto de venta móvil</span><span><Check /> Productos y clientes</span><span><Check /> Caja e informes</span></div><a className="gda-btn-light" href="https://gda-pos-mobile.vercel.app" target="_blank" rel="noreferrer">Abrir GDA POS móvil <ArrowRight /></a></div><div className="gda-phone-wrap"><div className="gda-phone"><div className="gda-phone-notch" /><div className="gda-phone-head"><span>GDA POS</span><i>●</i></div><div className="gda-phone-greeting"><small>BUEN DÍA</small><b>Tu negocio,<br />en marcha.</b></div><div className="gda-phone-card"><small>Acceso rápido</small><div><ShoppingCart /><b>Vender</b><ArrowRight /></div><div><Wallet /><b>Caja</b><ArrowRight /></div><div><Package /><b>Productos</b><ArrowRight /></div></div><div className="gda-phone-nav"><span>⌂</span><span>▦</span><span>▤</span><span>◷</span></div></div><div className="gda-phone-orbit" /></div></section>

        <section className="gda-faq" id="faq" data-reveal><div className="gda-faq-title"><div className="gda-eyebrow"><i /> PREGUNTAS FRECUENTES</div><h2>¿Querés saber<br /><span>algo más?</span></h2><p>Información práctica para empezar a usar GDA POS.</p></div><div className="gda-faq-list">{faqs.map(([question, answer], index) => <article key={question} className={openFaq === index ? 'active' : ''}><button onClick={() => setOpenFaq(openFaq === index ? -1 : index)} aria-expanded={openFaq === index}><span>{question}</span><i>{openFaq === index ? '−' : '+'}</i></button>{openFaq === index && <p>{answer}</p>}</article>)}</div></section>

        <section className="gda-cta" data-reveal><div className="gda-cta-orb" /><div className="gda-eyebrow"><i /> EMPEZÁ CON GDA POS</div><h2>Tu negocio merece<br />una vista completa.</h2><p>Ingresá a tu cuenta para continuar con la operación.</p><Link className="gda-btn-light" to="/login">Ingresar al sistema <ArrowRight /></Link><span className="gda-cta-note">El acceso depende de tu usuario y sus permisos.</span></section>
      </main>
      <footer className="gda-footer"><a href="#inicio" className="gda-brand"><span className="gda-brand-icon">G</span><span>GDA <b>POS</b><small>GESTIÓN SIMPLE. NEGOCIO EN CONTROL.</small></span></a><span>Ventas, caja e inventario en un solo sistema.</span><div><a href="#modulos">Módulos</a><a href="#faq">Ayuda</a><Link to="/login">Ingresar</Link></div><small>© {new Date().getFullYear()} GDA POS</small></footer>
    </div>
  );
}
