const TITULOS = { clientes: 'Clientes', repartidores: 'Repartidores', envios: 'Envíos' };
let actual = 'clientes';
let datos = [];

const $ = (s) => document.querySelector(s);
const msg = (texto, tipo = 'ok') => {
  const m = $('#crud-msg');
  m.textContent = texto;
  m.className = 'msg ' + tipo;
};

async function api(url, opciones) {
  const r = await fetch(url, opciones);
  const cuerpo = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(cuerpo.error || 'Error ' + r.status);
  return cuerpo;
}


function aplanar(obj, prefijo = '', salida = {}) {
  for (const [k, v] of Object.entries(obj || {})) {
    const clave = prefijo + k;
    if (Array.isArray(v)) {
      salida[clave] = v.length + ' elemento(s)';
    } else if (v && typeof v === 'object') {
      aplanar(v, clave + '.', salida);
    } else {
      salida[clave] = v;
    }
  }
  return salida;
}

function tablaHTML(filas, conAcciones) {
  if (!filas.length) return '<p class="vacio">Sin resultados.</p>';
  const planas = filas.map((f) => aplanar(f));
  const cols = [...new Set(planas.flatMap((p) => Object.keys(p)))];
  const esc = (t) => String(t ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  let h = '<table><thead><tr>' + cols.map((c) => `<th>${esc(c)}</th>`).join('') + (conAcciones ? '<th>Acciones</th>' : '') + '</tr></thead><tbody>';
  planas.forEach((p, i) => {
    h += '<tr>' + cols.map((c) => `<td>${esc(p[c])}</td>`).join('');
    if (conAcciones) {
      h += `<td><div class="acciones"><button data-editar="${i}">Editar</button><button class="peligro" data-borrar="${i}">Eliminar</button></div></td>`;
    }
    h += '</tr>';
  });
  return h + '</tbody></table>';
}


async function cargar() {
  $('#crud-titulo').textContent = 'CRUD de ' + TITULOS[actual];
  try {
    datos = await api('/api/' + actual);
    $('#crud-tabla').innerHTML = tablaHTML(datos, true);
  } catch (e) { msg(e.message, 'error'); }
}

function limpiarForm() {
  $('#crud-id').value = '';
  $('#crud-json').value = '';
  $('#crud-guardar').textContent = 'Guardar';
}

$('#crud-form').addEventListener('submit', async (ev) => {
  ev.preventDefault();
  let cuerpo;
  try { cuerpo = JSON.parse($('#crud-json').value); }
  catch { return msg('El JSON no es válido', 'error'); }
  const id = $('#crud-id').value;
  try {
    await api('/api/' + actual + (id ? '/' + id : ''), {
      method: id ? 'PUT' : 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(cuerpo),
    });
    msg(id ? 'Registro actualizado' : 'Registro creado');
    limpiarForm();
    cargar();
  } catch (e) { msg(e.message, 'error'); }
});

$('#crud-cancelar').addEventListener('click', () => { limpiarForm(); msg(''); });


$('#crud-plantilla').addEventListener('click', () => {
  if (!datos.length) return msg('No hay documentos para usar de plantilla', 'error');
  const { _id, ...resto } = datos[0];
  $('#crud-id').value = '';
  $('#crud-json').value = JSON.stringify(resto, null, 2);
  $('#crud-guardar').textContent = 'Guardar';
});

document.addEventListener('click', async (ev) => {
  const ed = ev.target.dataset.editar, bo = ev.target.dataset.borrar;
  if (ed !== undefined) {
    const { _id, ...resto } = datos[ed];
    $('#crud-id').value = _id;
    $('#crud-json').value = JSON.stringify(resto, null, 2);
    $('#crud-guardar').textContent = 'Actualizar';
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }
  if (bo !== undefined) {
    if (!confirm('¿Eliminar este registro?')) return;
    try {
      await api('/api/' + actual + '/' + datos[bo]._id, { method: 'DELETE' });
      msg('Registro eliminado');
      cargar();
    } catch (e) { msg(e.message, 'error'); }
  }
});


document.querySelectorAll('#tabs button').forEach((b) => {
  b.addEventListener('click', () => {
    document.querySelectorAll('#tabs button').forEach((x) => x.classList.remove('active'));
    b.classList.add('active');
    const t = b.dataset.tab;
    if (t === 'busquedas') {
      $('#crud').classList.add('oculto');
      $('#busquedas').classList.remove('oculto');
    } else {
      actual = t;
      $('#busquedas').classList.add('oculto');
      $('#crud').classList.remove('oculto');
      limpiarForm(); msg('');
      cargar();
    }
  });
});


document.querySelectorAll('.busqueda form').forEach((f) => {
  f.addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const params = new URLSearchParams();
    new FormData(f).forEach((v, k) => { if (v !== '') params.append(k, v); });
    const cont = f.nextElementSibling;
    try {
      const filas = await api(f.dataset.url + '?' + params.toString());
      cont.innerHTML = tablaHTML(filas, false);
    } catch (e) { cont.innerHTML = `<p class="msg error">${e.message}</p>`; }
  });
});

cargar();
