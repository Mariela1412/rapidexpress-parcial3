/* RapidExpress: consola de operaciones (JavaScript sin dependencias) */

// ---------- Catálogos ----------
const DEPARTAMENTOS = ['Ahuachapán', 'Cabañas', 'Chalatenango', 'Cuscatlán', 'La Libertad', 'La Paz', 'La Unión',
  'Morazán', 'San Miguel', 'San Salvador', 'San Vicente', 'Santa Ana', 'Sonsonate', 'Usulután'];
const ESTADOS = ['pendiente', 'en ruta', 'entregado', 'devuelto'];
const NOMBRE_ESTADO = { pendiente: 'Pendiente', 'en ruta': 'En ruta', entregado: 'Entregado', devuelto: 'Devuelto' };
const VEHICULOS = ['moto', 'pickup', 'camión'];

// ---------- Utilidades ----------
const $ = (s, r = document) => r.querySelector(s);
const esc = (t) => String(t ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const leer = (o, ruta) => ruta.split('.').reduce((a, k) => a?.[k], o);
const poner = (o, ruta, v) => {
  const ks = ruta.split('.'); let a = o;
  ks.slice(0, -1).forEach((k) => { a[k] = a[k] && typeof a[k] === 'object' ? a[k] : {}; a = a[k]; });
  a[ks.at(-1)] = v;
};
const dinero = new Intl.NumberFormat('es-SV', { style: 'currency', currency: 'USD' });
const fechaCorta = (v) => (v ? new Date(v).toLocaleDateString('es-SV', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }) : '');
const fechaHora = (v) => (v ? new Date(v).toLocaleString('es-SV', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '');
const aInputFecha = (v) => (v ? new Date(v).toISOString().slice(0, 10) : '');
const deInputFecha = (v) => (v ? `${v}T12:00:00.000Z` : undefined);
const normalizar = (t) => String(t ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const capital = (t) => (t ? t[0].toUpperCase() + t.slice(1) : '');
const plural = (n, uno, varios) => `${n} ${n === 1 ? uno : varios}`;

function traducirError(m = '') {
  if (m.includes('E11000')) return 'Ya existe un registro con ese código. Usa otro valor.';
  if (m.includes('Failed to fetch')) return 'No hay conexión con el servidor. Revisa que esté en ejecución.';
  return m;
}

async function api(url, opciones = {}) {
  const r = await fetch(url, { headers: { 'Content-Type': 'application/json' }, ...opciones });
  const cuerpo = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(traducirError(cuerpo.error || `Error ${r.status}`));
  return cuerpo;
}

function avisar(texto, tipo = 'ok') {
  const el = document.createElement('div');
  el.className = `aviso ${tipo}`;
  el.textContent = texto;
  $('#avisos').append(el);
  setTimeout(() => el.remove(), tipo === 'error' ? 6000 : 3200);
}

function confirmar(titulo, texto, accion = 'Eliminar') {
  const d = $('#confirmar');
  $('#confirmar-titulo').textContent = titulo;
  $('#confirmar-texto').textContent = texto;
  $('#confirmar-si').textContent = accion;
  d.returnValue = '';
  d.showModal();
  return new Promise((ok) => d.addEventListener('close', () => ok(d.returnValue === 'si'), { once: true }));
}

// ---------- Estado ----------
const estado = {
  vista: 'envios',
  datos: { clientes: [], repartidores: [], envios: [] },
  filtro: '',
  texto: '',
  editando: null, // documento original en edición
};
const porId = (col, id) => estado.datos[col].find((d) => d._id === id);
const nombreDe = (col, id) => porId(col, id)?.nombre ?? '';

// ---------- Barra de estado del envío ----------
// Tres tramos (registrado, en ruta, entregado) que se llenan hasta la etapa actual,
// más una línea de contexto: cuánto lleva en ese estado o cuándo se entregó.
const ETAPAS = ['Registrado', 'En ruta', 'Entregado'];
const relativo = new Intl.RelativeTimeFormat('es', { numeric: 'auto' });
function haceCuanto(fecha) {
  const dias = Math.round((new Date(fecha) - Date.now()) / 86400000);
  if (Math.abs(dias) < 1) {
    const horas = Math.round((new Date(fecha) - Date.now()) / 3600000);
    return horas === 0 ? 'hace un momento' : relativo.format(horas, 'hour');
  }
  return Math.abs(dias) < 30 ? relativo.format(dias, 'day') : `el ${fechaCorta(fecha)}`;
}
function barraEstado(d) {
  const e = d.estado;
  const llenos = { pendiente: 1, 'en ruta': 2, entregado: 3, devuelto: 2 }[e] ?? 0;
  const desde = [...(d.historialEstados || [])].reverse().find((h) => h.estado === e)?.fecha;
  const contexto = e === 'entregado'
    ? (d.fechaEntrega || desde ? `el ${fechaCorta(d.fechaEntrega || desde)}` : '')
    : e === 'devuelto'
      ? (desde ? haceCuanto(desde) : 'no se entregó')
      : (desde ? `desde ${haceCuanto(desde)}` : '');
  const tramos = ETAPAS.map((t, i) => `<span class="tramo${i < llenos ? ' lleno' : ''}${e === 'devuelto' && i === 2 ? ' corte' : ''}" title="${t}"></span>`).join('');
  const nombre = NOMBRE_ESTADO[e] ?? esc(e);
  const paso = e === 'devuelto' ? 'devuelto antes de la entrega' : `paso ${llenos} de 3`;
  return `<span class="estado-envio e-${String(e).replace(' ', '-')}">
    <span class="fila-estado"><span class="txt">${nombre}</span>${contexto ? `<span class="cuando">${esc(contexto)}</span>` : ''}</span>
    <span class="tramos" role="img" aria-label="${nombre}, ${paso}">${tramos}</span></span>`;
}

// ---------- Definición de entidades ----------
const opcionesDe = (lista, etiquetas = {}) => lista.map((v) => ({ v, t: etiquetas[v] ?? capital(v) }));
const deptos = opcionesDe(DEPARTAMENTOS);

const ENTIDADES = {
  envios: {
    titulo: 'Envíos', singular: 'envío', nuevo: 'Nuevo envío', articulo: 'este envío',
    buscar: 'Buscar por código, cliente o destino',
    texto: (d) => [d.codigoRastreo, nombreDe('clientes', d.id_cliente), nombreDe('repartidores', d.id_repartidor), d.destino?.departamento, d.destino?.municipio].join(' '),
    nombre: (d) => d.codigoRastreo,
    filtros: ESTADOS,
    columnas: [
      { t: 'Código', v: (d) => `<button type="button" class="enlace codigo" data-abrir="${d._id}">${esc(d.codigoRastreo)}</button>` },
      { t: 'Cliente', v: (d) => esc(nombreDe('clientes', d.id_cliente)) || '<span class="sec">Sin cliente</span>', c: 'ocultar-movil' },
      { t: 'Destino', v: (d) => `${esc(d.destino?.municipio)}<span class="sec">${esc(d.destino?.departamento)}</span>` },
      { t: 'Estado', v: (d) => barraEstado(d) },
      { t: 'Repartidor', v: (d) => esc(nombreDe('repartidores', d.id_repartidor)) || '<span class="sec">Sin asignar</span>', c: 'ocultar-movil' },
      { t: 'Enviado', v: (d) => fechaCorta(d.fechaEnvio), c: 'ocultar-movil' },
      { t: 'Costo', v: (d) => (d.costoEnvio != null ? dinero.format(d.costoEnvio) : ''), c: 'num' },
    ],
    resumen: (l) => {
      const activos = l.filter((d) => d.estado === 'pendiente' || d.estado === 'en ruta').length;
      return `${plural(l.length, 'envío registrado', 'envíos registrados')}, ${activos} por entregar.`;
    },
    campos: () => {
      const clientes = estado.datos.clientes.map((c) => ({ v: c._id, t: c.nombre }));
      const actual = estado.editando?.id_repartidor;
      const reps = estado.datos.repartidores
        .filter((r) => r.estado === 'activo' || r._id === actual)
        .map((r) => ({ v: r._id, t: `${r.nombre} (${r.vehiculo})` }));
      return [
        { grupo: 'Envío' },
        { n: 'codigoRastreo', t: 'Código de rastreo', req: true, patron: '^[A-Z]{2}-\\d{4,}$', ayuda: 'Formato RE-0001' },
        { n: 'estado', t: 'Estado', tipo: 'select', ops: opcionesDe(ESTADOS, NOMBRE_ESTADO), req: true },
        { n: 'id_cliente', t: 'Cliente', tipo: 'select', ops: clientes, req: true, ancho: true },
        { n: 'id_repartidor', t: 'Repartidor', tipo: 'select', ops: reps, opc: true, ancho: true, ayuda: 'Solo aparecen repartidores activos' },
        { n: 'costoEnvio', t: 'Costo (US$)', tipo: 'number', min: 0, paso: '0.01', req: true },
        { n: 'peso', t: 'Peso (kg)', tipo: 'number', min: 0, paso: '0.1', opc: true },
        { n: 'fechaEnvio', t: 'Fecha de envío', tipo: 'date', req: true },
        { n: 'fechaEntrega', t: 'Fecha de entrega', tipo: 'date', opc: true },
        { grupo: 'Destino' },
        { n: 'destino.departamento', t: 'Departamento', tipo: 'select', ops: deptos, req: true },
        { n: 'destino.municipio', t: 'Municipio', req: true },
        { n: 'destino.direccion', t: 'Dirección', req: true, ancho: true },
        { grupo: 'Seguimiento' },
        { n: '_nota', t: 'Nota del cambio de estado', opc: true, ancho: true, virtual: true, ayuda: 'Se guarda en el historial cuando el estado cambia' },
        { tipo: 'historial' },
      ];
    },
    nuevoDoc: () => ({ codigoRastreo: siguienteCodigo(), estado: 'pendiente', fechaEnvio: new Date().toISOString() }),
    antesDeGuardar(doc, previo, extra) {
      if (doc.estado === 'entregado' && !doc.fechaEntrega) doc.fechaEntrega = new Date().toISOString();
      if (!previo || previo.estado !== doc.estado) {
        const ubicacion = doc.estado === 'pendiente' ? 'Bodega central' : doc.destino.municipio;
        const comentario = extra._nota || { pendiente: 'Paquete registrado', 'en ruta': 'Salió a reparto', entregado: 'Entregado al destinatario', devuelto: 'Devuelto al remitente' }[doc.estado];
        doc.historialEstados = [...(previo?.historialEstados || []), { estado: doc.estado, fecha: new Date().toISOString(), ubicacion, comentario }];
      }
    },
  },

  clientes: {
    titulo: 'Clientes', singular: 'cliente', nuevo: 'Nuevo cliente', articulo: 'este cliente',
    buscar: 'Buscar por nombre, DUI o correo',
    texto: (d) => [d.nombre, d.dui, d.email, d.telefono, d.direccion?.departamento, d.direccion?.municipio].join(' '),
    nombre: (d) => d.nombre,
    columnas: [
      { t: 'Nombre', v: (d) => `<button type="button" class="enlace" data-abrir="${d._id}">${esc(d.nombre)}</button><span class="sec">${esc(d.email)}</span>` },
      { t: 'DUI', v: (d) => esc(d.dui), c: 'ocultar-movil' },
      { t: 'Teléfono', v: (d) => esc(d.telefono) },
      { t: 'Ubicación', v: (d) => `${esc(d.direccion?.municipio)}<span class="sec">${esc(d.direccion?.departamento)}</span>`, c: 'ocultar-movil' },
      { t: 'Envíos', v: (d) => estado.datos.envios.filter((e) => e.id_cliente === d._id).length, c: 'num' },
    ],
    resumen: (l) => `${plural(l.length, 'cliente', 'clientes')}.`,
    campos: () => [
      { grupo: 'Datos personales' },
      { n: 'nombre', t: 'Nombre completo', req: true, ancho: true },
      { n: 'dui', t: 'DUI', req: true, patron: '^\\d{8}-\\d$', ayuda: 'Formato 01234567-8' },
      { n: 'telefono', t: 'Teléfono', tipo: 'tel', req: true, patron: '^\\d{4}-\\d{4}$', ayuda: 'Formato 7000-0000' },
      { n: 'email', t: 'Correo electrónico', tipo: 'email', opc: true, ancho: true },
      { grupo: 'Dirección' },
      { n: 'direccion.departamento', t: 'Departamento', tipo: 'select', ops: deptos, req: true },
      { n: 'direccion.municipio', t: 'Municipio', req: true },
      { n: 'direccion.detalle', t: 'Detalle', req: true, ancho: true, ayuda: 'Colonia, calle y número de casa' },
    ],
    nuevoDoc: () => ({}),
    antesDeGuardar(doc, previo) {
      doc.auditoria = [...(previo?.auditoria || []), { fecha: new Date().toISOString(), usuario: 'admin', accion: previo ? 'actualizacion' : 'creacion' }];
    },
    avisoBorrar: (d) => {
      const n = estado.datos.envios.filter((e) => e.id_cliente === d._id).length;
      return n ? `Tiene ${plural(n, 'envío asociado', 'envíos asociados')}; quedarán sin cliente.` : '';
    },
  },

  repartidores: {
    titulo: 'Repartidores', singular: 'repartidor', nuevo: 'Nuevo repartidor', articulo: 'este repartidor',
    buscar: 'Buscar por nombre, vehículo o zona',
    texto: (d) => [d.nombre, d.dui, d.telefono, d.vehiculo, ...(d.zonas || []).map((z) => z.departamento)].join(' '),
    nombre: (d) => d.nombre,
    filtros: ['activo', 'inactivo'],
    columnas: [
      { t: 'Nombre', v: (d) => `<button type="button" class="enlace" data-abrir="${d._id}">${esc(d.nombre)}</button><span class="sec">${esc(d.telefono)}</span>` },
      { t: 'Estado', v: (d) => `<span class="punto ${esc(d.estado)}">${esc(capital(d.estado))}</span>` },
      { t: 'Vehículo', v: (d) => esc(capital(d.vehiculo)) },
      { t: 'Zonas', v: (d) => esc((d.zonas || []).map((z) => z.departamento).join(', ')), c: 'ocultar-movil' },
      { t: 'En curso', v: (d) => estado.datos.envios.filter((e) => e.id_repartidor === d._id && e.estado === 'en ruta').length, c: 'num' },
      { t: 'Entregados', v: (d) => estado.datos.envios.filter((e) => e.id_repartidor === d._id && e.estado === 'entregado').length, c: 'num' },
    ],
    resumen: (l) => `${plural(l.length, 'repartidor', 'repartidores')}, ${l.filter((r) => r.estado === 'activo').length} activos.`,
    campos: () => [
      { grupo: 'Datos personales' },
      { n: 'nombre', t: 'Nombre completo', req: true, ancho: true },
      { n: 'dui', t: 'DUI', req: true, patron: '^\\d{8}-\\d$', ayuda: 'Formato 01234567-8' },
      { n: 'telefono', t: 'Teléfono', tipo: 'tel', req: true, patron: '^\\d{4}-\\d{4}$', ayuda: 'Formato 7000-0000' },
      { grupo: 'Operación' },
      { n: 'vehiculo', t: 'Vehículo', tipo: 'select', ops: opcionesDe(VEHICULOS), req: true },
      { n: 'estado', t: 'Disponibilidad', tipo: 'select', ops: [{ v: 'activo', t: 'Activo' }, { v: 'inactivo', t: 'Inactivo' }], req: true },
      { n: 'zonas', t: 'Zonas de cobertura', tipo: 'zonas', ancho: true },
    ],
    nuevoDoc: () => ({ estado: 'activo', zonas: [] }),
    avisoBorrar: (d) => {
      const n = estado.datos.envios.filter((e) => e.id_repartidor === d._id && ['pendiente', 'en ruta'].includes(e.estado)).length;
      return n ? `Tiene ${plural(n, 'envío por entregar', 'envíos por entregar')}; reasígnalos antes.` : '';
    },
  },
};

function siguienteCodigo() {
  const max = estado.datos.envios.reduce((m, e) => Math.max(m, Number(/^RE-(\d+)$/.exec(e.codigoRastreo)?.[1] || 0)), 0);
  return `RE-${String(max + 1).padStart(4, '0')}`;
}

// ---------- Carga ----------
async function cargar(cols = Object.keys(estado.datos)) {
  const r = await Promise.all(cols.map((c) => api(`/api/${c}?limit=500`)));
  cols.forEach((c, i) => { estado.datos[c] = r[i]; });
}

// ---------- Render de la lista ----------
function render() {
  const v = estado.vista;
  document.querySelectorAll('.menu a').forEach((a) => { if (a.dataset.vista === v) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });

  const esReporte = v === 'reportes';
  $('#vista-lista').hidden = esReporte;
  $('#vista-reportes').hidden = !esReporte;
  $('#btn-nuevo').hidden = esReporte;

  if (esReporte) {
    $('#titulo').textContent = 'Reportes';
    $('#resumen').textContent = 'Consultas operativas sobre envíos, repartidores, pagos y clientes.';
    document.title = 'Reportes | RapidExpress';
    return renderReportes();
  }

  const E = ENTIDADES[v];
  const lista = estado.datos[v];
  $('#titulo').textContent = E.titulo;
  $('#resumen').textContent = E.resumen(lista);
  $('#btn-nuevo').textContent = E.nuevo;
  $('#buscar').placeholder = E.buscar;
  document.title = `${E.titulo} | RapidExpress`;

  // filtros con conteo
  const f = $('#filtros');
  if (E.filtros) {
    const conteo = (x) => lista.filter((d) => d.estado === x).length;
    f.innerHTML = [['', 'Todos', lista.length], ...E.filtros.map((x) => [x, NOMBRE_ESTADO[x] ?? capital(x), conteo(x)])]
      .map(([val, t, n]) => `<button type="button" data-filtro="${esc(val)}" aria-pressed="${estado.filtro === val}">${esc(t)} <span class="n">${n}</span></button>`).join('');
  } else f.innerHTML = '';

  const q = normalizar(estado.texto);
  const filas = lista.filter((d) => (!estado.filtro || d.estado === estado.filtro) && (!q || normalizar(E.texto(d)).includes(q)));
  $('#tabla').innerHTML = tabla(E.columnas, filas, true) || vacio(E, lista.length);
}

function tabla(columnas, filas, clic = false) {
  if (!filas.length) return '';
  return `<table><thead><tr>${columnas.map((c) => `<th class="${c.c || ''}">${c.t}</th>`).join('')}</tr></thead><tbody>${
    filas.map((d) => `<tr${clic ? ` class="clic" data-fila="${d._id}"` : ''}>${columnas.map((c) => `<td class="${c.c || ''}">${c.v(d)}</td>`).join('')}</tr>`).join('')
  }</tbody></table>`;
}

function vacio(E, total) {
  if (!total) return `<div class="vacio"><strong>Aún no hay ${E.titulo.toLowerCase()}</strong>Registra el primero para empezar.<br><button type="button" class="btn primario" data-nuevo>${E.nuevo}</button></div>`;
  return '<div class="vacio"><strong>Sin coincidencias</strong>Prueba con otro término o quita el filtro de estado.</div>';
}

// ---------- Formulario ----------
function campoHTML(c, doc) {
  if (c.grupo) return `</div></fieldset><fieldset><legend>${c.grupo}</legend><div class="rejilla">`;
  if (c.tipo === 'historial') return historialHTML(doc);
  const id = `f-${c.n.replace(/\./g, '-')}`;
  let val = c.virtual ? '' : leer(doc, c.n);
  if (c.tipo === 'date') val = aInputFecha(val);
  const etiqueta = `<label for="${id}">${c.t}${c.opc ? ' <span class="opc">(opcional)</span>' : ''}</label>`;
  const ayuda = c.ayuda ? `<span class="ayuda" id="${id}-a">${c.ayuda}</span>` : '';
  const comun = `id="${id}" name="${c.n}"${c.req ? ' required' : ''}${c.ayuda ? ` aria-describedby="${id}-a"` : ''}`;
  let control;
  if (c.tipo === 'select') {
    control = `<select ${comun}><option value="">${c.req ? 'Selecciona…' : 'Ninguno'}</option>${
      c.ops.map((o) => `<option value="${esc(o.v)}"${String(o.v) === String(val ?? '') ? ' selected' : ''}>${esc(o.t)}</option>`).join('')}</select>`;
  } else if (c.tipo === 'zonas') {
    return `<div class="campo ancho"><span class="campo-titulo"><label>${c.t}</label></span><div class="zonas" id="zonas">${(val || []).map(zonaHTML).join('')}</div>
      <div><button type="button" class="btn secundario" data-agregar-zona>Agregar zona</button></div></div>`;
  } else {
    const extra = [c.patron && `pattern="${c.patron}"`, c.min != null && `min="${c.min}"`, c.paso && `step="${c.paso}"`].filter(Boolean).join(' ');
    control = `<input ${comun} type="${c.tipo || 'text'}" value="${esc(val)}" ${extra} autocomplete="off">`;
  }
  return `<div class="campo${c.ancho ? ' ancho' : ''}">${etiqueta}${control}${ayuda}</div>`;
}

function zonaHTML(z = {}) {
  return `<div class="zona">
    <select aria-label="Departamento" data-zona-dep required><option value="">Departamento…</option>${DEPARTAMENTOS.map((d) => `<option${d === z.departamento ? ' selected' : ''}>${d}</option>`).join('')}</select>
    <input aria-label="Municipios" data-zona-mun placeholder="Municipios separados por coma" value="${esc((z.municipios || []).join(', '))}">
    <button type="button" class="btn icono" data-quitar-zona aria-label="Quitar zona"><svg viewBox="0 0 20 20" width="16" height="16" aria-hidden="true"><path d="M5 5l10 10M15 5L5 15" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg></button>
  </div>`;
}

function historialHTML(doc) {
  const h = doc.historialEstados || [];
  if (!h.length) return '<p class="ayuda campo ancho">El historial empieza cuando guardes el envío.</p>';
  return `<ol class="historial campo ancho" aria-label="Historial de estados">${h.map((x) => `<li class="e-${String(x.estado).replace(' ', '-')}">
    <strong>${NOMBRE_ESTADO[x.estado] ?? esc(x.estado)}</strong> en ${esc(x.ubicacion)}
    ${x.comentario ? `<span class="sec">${esc(x.comentario)}</span>` : ''}<span class="sec">${fechaHora(x.fecha)}</span></li>`).join('')}</ol>`;
}

// Abre un registro pidiéndolo a la API (GET /api/:coleccion/:id) para editar siempre la versión más reciente.
async function verRegistro(id) {
  const vista = estado.vista;
  try {
    const doc = await api(`/api/${vista}/${id}`);
    const lista = estado.datos[vista];
    const i = lista.findIndex((d) => d._id === id);
    if (i >= 0) lista[i] = doc;
    if (estado.vista === vista) abrirForm(doc);
  } catch (e) {
    avisar(e.message === 'No encontrado' ? 'Este registro ya no existe. Se actualizó la lista.' : e.message, 'error');
    await cargar([vista]);
    render();
  }
}

function abrirForm(doc) {
  const E = ENTIDADES[estado.vista];
  estado.editando = doc || null;
  const base = doc || E.nuevoDoc();
  $('#hoja-titulo').textContent = doc ? `${capital(E.singular)} ${E.nombre(doc)}` : E.nuevo;
  $('#btn-guardar').textContent = doc ? 'Guardar cambios' : `Crear ${E.singular}`;
  $('#btn-eliminar').hidden = !doc;
  $('#btn-eliminar').textContent = `Eliminar ${E.singular}`;
  const html = E.campos().map((c) => campoHTML(c, base)).join('');
  $('#campos').innerHTML = `<fieldset><div class="rejilla">${html}</div></fieldset>`.replace('<fieldset><div class="rejilla"></div></fieldset>', '');
  $('#hoja').showModal();
  $('#campos').querySelector('input, select')?.focus();
}

function validar(form) {
  form.querySelectorAll('.campo .error').forEach((e) => e.remove());
  form.querySelectorAll('[aria-invalid]').forEach((e) => e.removeAttribute('aria-invalid'));
  let primero = null;
  form.querySelectorAll('input, select').forEach((el) => {
    if (el.checkValidity()) return;
    el.setAttribute('aria-invalid', 'true');
    const campo = el.closest('.campo');
    if (campo) {
      const m = document.createElement('span');
      m.className = 'error';
      m.textContent = el.validity.valueMissing ? 'Este campo es obligatorio.'
        : el.validity.patternMismatch ? 'El formato no es válido.'
        : el.validity.typeMismatch ? 'Escribe un correo válido.'
        : el.validity.rangeUnderflow ? 'El valor no puede ser negativo.' : el.validationMessage;
      campo.append(m);
    }
    primero ??= el;
  });
  primero?.focus();
  return !primero;
}

function leerForm(form) {
  const E = ENTIDADES[estado.vista];
  const doc = {}; const extra = {};
  for (const c of E.campos()) {
    if (!c.n) continue;
    if (c.tipo === 'zonas') {
      doc.zonas = [...form.querySelectorAll('.zona')].map((z) => ({
        departamento: $('[data-zona-dep]', z).value,
        municipios: $('[data-zona-mun]', z).value.split(',').map((s) => s.trim()).filter(Boolean),
      })).filter((z) => z.departamento);
      continue;
    }
    let v = form.elements[c.n].value.trim();
    if (c.virtual) { extra[c.n] = v; continue; }
    if (v === '') { if (c.opc && estado.editando && leer(estado.editando, c.n) != null) poner(doc, c.n, null); continue; }
    if (c.tipo === 'number') v = Number(v);
    if (c.tipo === 'date') v = deInputFecha(v);
    poner(doc, c.n, v);
  }
  return { doc, extra };
}

async function guardar(ev) {
  ev.preventDefault();
  const form = ev.target;
  if (!validar(form)) return;
  const E = ENTIDADES[estado.vista];
  const { doc, extra } = leerForm(form);
  const previo = estado.editando;
  E.antesDeGuardar?.(doc, previo, extra);
  const btn = $('#btn-guardar');
  btn.disabled = true;
  try {
    await api(`/api/${estado.vista}${previo ? `/${previo._id}` : ''}`, { method: previo ? 'PUT' : 'POST', body: JSON.stringify(doc) });
    $('#hoja').close();
    avisar(previo ? 'Cambios guardados' : `${capital(E.singular)} creado`);
    await cargar([estado.vista]);
    render();
  } catch (e) {
    avisar(e.message, 'error');
  } finally { btn.disabled = false; }
}

async function eliminar() {
  const E = ENTIDADES[estado.vista];
  const d = estado.editando;
  const extra = E.avisoBorrar?.(d) || '';
  const ok = await confirmar(`¿Eliminar ${E.articulo}?`, `${E.nombre(d)} se borrará de forma permanente. ${extra}`.trim(), `Eliminar ${E.singular}`);
  if (!ok) return;
  try {
    await api(`/api/${estado.vista}/${d._id}`, { method: 'DELETE' });
    $('#hoja').close();
    avisar(`${capital(E.singular)} eliminado`);
    await cargar([estado.vista]);
    render();
  } catch (e) { avisar(e.message, 'error'); }
}

// ---------- Reportes ----------
const REPORTES = [
  {
    id: 'envios', t: 'Envíos por entregar', d: 'Envíos pendientes o en ruta, ordenados del más caro al más barato.',
    url: '/api/busquedas/envios',
    filtros: [
      { n: 'estado', t: 'Estado', tipo: 'select', ops: [{ v: '', t: 'Pendientes y en ruta' }, { v: 'pendiente', t: 'Pendiente' }, { v: 'en ruta', t: 'En ruta' }] },
      { n: 'departamento', t: 'Departamento', tipo: 'select', ops: [{ v: '', t: 'Todos' }, ...deptos] },
      { n: 'costoMin', t: 'Costo mínimo', tipo: 'number', corto: true },
      { n: 'costoMax', t: 'Costo máximo', tipo: 'number', corto: true },
    ],
    cols: [
      { t: 'Código', v: (d) => `<span class="codigo">${esc(d.codigoRastreo)}</span>` },
      { t: 'Cliente', v: (d) => esc(nombreDe('clientes', d.id_cliente)) },
      { t: 'Destino', v: (d) => `${esc(d.destino?.municipio)}<span class="sec">${esc(d.destino?.departamento)}</span>` },
      { t: 'Estado', v: (d) => barraEstado(d) },
      { t: 'Costo', v: (d) => dinero.format(d.costoEnvio || 0), c: 'num' },
    ],
  },
  {
    id: 'reps', t: 'Repartidores por zona', d: 'Quién puede cubrir un departamento según su disponibilidad.',
    url: '/api/busquedas/repartidores-disponibles',
    filtros: [
      { n: 'disponible', t: 'Disponibilidad', tipo: 'select', ops: [{ v: 'true', t: 'Activos' }, { v: 'false', t: 'Inactivos' }] },
      { n: 'zona', t: 'Departamento', tipo: 'select', ops: [{ v: '', t: 'Todos' }, ...deptos] },
    ],
    cols: [
      { t: 'Repartidor', v: (d) => `${esc(d.nombre)}<span class="sec">${esc(d.telefono)}</span>` },
      { t: 'Vehículo', v: (d) => esc(capital(d.vehiculo)) },
      { t: 'Estado', v: (d) => `<span class="punto ${esc(d.estado)}">${esc(capital(d.estado))}</span>` },
      { t: 'Zonas', v: (d) => esc((d.zonas || []).map((z) => z.departamento).join(', ')) },
    ],
  },
  {
    id: 'pagos', t: 'Pagos por revisar', d: 'Pagos pendientes o fallidos que necesitan seguimiento.',
    url: '/api/busquedas/pagos-revision',
    filtros: [
      { n: 'estado', t: 'Estado', tipo: 'select', ops: [{ v: '', t: 'Pendientes y fallidos' }, { v: 'pendiente', t: 'Pendiente' }, { v: 'fallido', t: 'Fallido' }] },
      { n: 'metodo', t: 'Método', tipo: 'select', ops: [{ v: '', t: 'Todos' }, { v: 'efectivo', t: 'Efectivo' }, { v: 'tarjeta', t: 'Tarjeta' }, { v: 'transferencia', t: 'Transferencia' }] },
      { n: 'montoMin', t: 'Monto mínimo', tipo: 'number', corto: true },
      { n: 'montoMax', t: 'Monto máximo', tipo: 'number', corto: true },
    ],
    cols: [
      { t: 'Envío', v: (d) => `<span class="codigo">${esc(porId('envios', d.id_envio)?.codigoRastreo || 'Desconocido')}</span>` },
      { t: 'Método', v: (d) => esc(capital(d.metodoPago)) },
      { t: 'Estado', v: (d) => `<span class="punto ${esc(d.estado)}">${esc(capital(d.estado))}</span>` },
      { t: 'Fecha', v: (d) => fechaCorta(d.fecha) },
      { t: 'Monto', v: (d) => dinero.format(d.monto || 0), c: 'num' },
    ],
  },
  {
    id: 'ctop', t: 'Clientes frecuentes', d: 'Clientes con más envíos y el total que han pagado en costos de envío.',
    url: '/api/busquedas/clientes-top',
    filtros: [
      { n: 'minEnvios', t: 'Envíos mínimos', tipo: 'number', corto: true },
      { n: 'limite', t: 'Mostrar', tipo: 'number', corto: true, ph: '10' },
    ],
    cols: [
      { t: 'Cliente', v: (d) => `${esc(d.cliente?.nombre || 'Cliente eliminado')}<span class="sec">${esc(d.cliente?.direccion?.departamento)}</span>` },
      { t: 'Envíos', v: (d) => d.totalEnvios, c: 'num' },
      { t: 'Costo acumulado', v: (d) => dinero.format(d.costoAcumulado || 0), c: 'num' },
    ],
  },
  {
    id: 'rtop', t: 'Repartidores con más entregas', d: 'Repartidores ordenados por envíos entregados.',
    url: '/api/busquedas/repartidores-top',
    filtros: [
      { n: 'minEntregas', t: 'Entregas mínimas', tipo: 'number', corto: true },
      { n: 'limite', t: 'Mostrar', tipo: 'number', corto: true, ph: '10' },
    ],
    cols: [
      { t: 'Repartidor', v: (d) => `${esc(d.repartidor?.nombre || 'Repartidor eliminado')}<span class="sec">${esc(capital(d.repartidor?.vehiculo))}</span>` },
      { t: 'Estado', v: (d) => `<span class="punto ${esc(d.repartidor?.estado)}">${esc(capital(d.repartidor?.estado))}</span>` },
      { t: 'Entregas', v: (d) => d.entregas, c: 'num' },
    ],
  },
];

function renderReportes() {
  const cont = $('#lista-reportes');
  if (cont.childElementCount) return;
  cont.innerHTML = REPORTES.map((r) => `<section class="reporte" aria-labelledby="r-${r.id}">
    <h2 id="r-${r.id}">${r.t}</h2><p>${r.d}</p>
    <form data-reporte="${r.id}">${r.filtros.map((f) => {
      const id = `r-${r.id}-${f.n}`;
      const ctrl = f.tipo === 'select'
        ? `<select id="${id}" name="${f.n}">${f.ops.map((o) => `<option value="${esc(o.v)}">${esc(o.t)}</option>`).join('')}</select>`
        : `<input id="${id}" name="${f.n}" type="number" min="0" step="any" placeholder="${f.ph || ''}">`;
      return `<div class="campo${f.corto ? ' corto' : ''}"><label for="${id}">${f.t}</label>${ctrl}</div>`;
    }).join('')}<button class="btn">Actualizar</button></form>
    <div class="tabla-wrap" data-resultado><div class="cargando">Cargando…</div></div></section>`).join('');
  cont.querySelectorAll('form').forEach(ejecutarReporte);
}

async function ejecutarReporte(form) {
  const r = REPORTES.find((x) => x.id === form.dataset.reporte);
  const out = form.nextElementSibling;
  const p = new URLSearchParams();
  new FormData(form).forEach((v, k) => { if (v !== '') p.append(k, v); });
  try {
    const filas = await api(`${r.url}?${p}`);
    out.innerHTML = tabla(r.cols, filas) || '<div class="vacio"><strong>Sin resultados</strong>Ningún registro cumple estos filtros.</div>';
  } catch (e) { out.innerHTML = `<div class="vacio"><strong>No se pudo cargar el reporte</strong>${esc(e.message)}</div>`; }
}

// ---------- Navegación y eventos ----------
function irA(vista) {
  estado.vista = ENTIDADES[vista] || vista === 'reportes' ? vista : 'envios';
  estado.filtro = ''; estado.texto = '';
  $('#buscar').value = '';
  render();
}

window.addEventListener('hashchange', () => irA(location.hash.slice(1)));
$('#btn-nuevo').addEventListener('click', () => abrirForm());
$('#buscar').addEventListener('input', (e) => { estado.texto = e.target.value; render(); });
$('#form').addEventListener('submit', guardar);
$('#btn-eliminar').addEventListener('click', eliminar);
$('#hoja').addEventListener('click', (e) => { if (e.target === e.currentTarget) e.currentTarget.close(); }); // clic en el fondo

document.addEventListener('click', (e) => {
  const t = e.target;
  if (t.closest('[data-cerrar]')) return $('#hoja').close();
  if (t.closest('[data-nuevo]')) return abrirForm();
  const fil = t.closest('[data-filtro]');
  if (fil) { estado.filtro = fil.dataset.filtro; return render(); }
  const fila = t.closest('[data-fila]');
  if (fila) return verRegistro(fila.dataset.fila);
  if (t.closest('[data-agregar-zona]')) { $('#zonas').insertAdjacentHTML('beforeend', zonaHTML()); return $('#zonas .zona:last-child select').focus(); }
  const q = t.closest('[data-quitar-zona]');
  if (q) return q.closest('.zona').remove();
});
document.addEventListener('submit', (e) => {
  if (e.target.dataset.reporte) { e.preventDefault(); ejecutarReporte(e.target); }
});

// ---------- Inicio ----------
(async function iniciar() {
  const con = $('#conexion');
  $('#tabla').innerHTML = '<div class="cargando">Cargando datos…</div>';
  try {
    await cargar();
    con.textContent = 'Conectado'; con.className = 'estado-conexion ok';
    irA(location.hash.slice(1));
  } catch (e) {
    con.textContent = 'Sin conexión'; con.className = 'estado-conexion error';
    $('#tabla').innerHTML = `<div class="vacio"><strong>No se pudieron cargar los datos</strong>${esc(e.message)}<br><button type="button" class="btn" onclick="location.reload()">Reintentar</button></div>`;
  }
}());
