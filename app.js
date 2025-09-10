/*********** CONFIG ***********/
const API_URL = 'https://script.google.com/macros/s/AKfycbzGRjqiJWr3n9fcVxnwgwYz_7li-HAVHhryk9N_XBzqMGEgTmmoyYhtcBQmzReOSh9k/exec';


/*********** STATE ***********/
let user = null;             // {id, nombre, email}
let discipulos = [];         // [{id, nombre}]
let lecciones = [];          // [{id, nro, titulo}]
let encuentros = [];         // listado cache

/*********** HELPERS HTTP ***********/
async function apiGet(params){
  const url = new URL(API_URL);
  Object.entries(params).forEach(([k,v])=> url.searchParams.set(k, v));
  const res = await fetch(url, { method: 'GET' });
  return res.json();
}
async function apiPost(params){
  const body = new URLSearchParams(params);
  const res = await fetch(API_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8' },
    body
  });
  return res.json();
}

/*********** UI HELPERS ***********/
function show(elemId){ document.getElementById(elemId).classList.remove('hidden'); }
function hide(elemId){ document.getElementById(elemId).classList.add('hidden'); }
function setText(id, text){ document.getElementById(id).textContent = text; }
function setHTML(id, html){ document.getElementById(id).innerHTML = html; }

/*********** LOGIN ***********/
document.getElementById('loginForm').addEventListener('submit', async (e)=>{
  e.preventDefault();
  const codigo_acceso = document.getElementById('codigoAcceso').value.trim();
  if (!codigo_acceso) return;

  const r = await apiPost({ action:'login', codigo_acceso });
  if (!r.ok) {
    setText('loginMsg', r.error || 'Error de acceso');
    return;
  }
  user = r.discipulador;
  await initApp();
});

async function initApp(){
  // Ocultar login / mostrar app
  hide('loginSection'); show('appSection');
  setText('discName', user.nombre);
  // Cargar datos base
  const [r1, r2] = await Promise.all([
    apiGet({ action:'listDiscipulos', discipulador_id: user.id }),
    apiGet({ action:'listLecciones' })
  ]);
  discipulos = r1.ok ? r1.discipulos : [];
  lecciones = r2.ok ? r2.lecciones : [];

  // Combos
  const selDis = document.getElementById('selDiscipulo');
  selDis.innerHTML = discipulos.map(d=>`<option value="${d.id}">${d.nombre}</option>`).join('');

  const selF = document.getElementById('filterDisc');
  selF.innerHTML = `<option value="">(Todos)</option>` + discipulos.map(d=>`<option value="${d.id}">${d.nombre}</option>`).join('');
  selF.onchange = renderHistorial;

  const selLecc = document.getElementById('selLeccion');
  selLecc.innerHTML = lecciones.map(l=>`<option value="${l.id}">${l.nro} - ${l.titulo}</option>`).join('');

  await refreshHistorial();  // llena historial + cache encuentros
  await refreshResumen();

  // Tabs
  document.querySelectorAll('.tabBtn').forEach(btn=>{
    btn.onclick = ()=>{
      ['tab-carga','tab-historial','tab-resumen'].forEach(id=>hide(id));
      const tab = 'tab-' + btn.dataset.tab;
      show(tab);
      if (tab==='tab-historial') renderHistorial();
      if (tab==='tab-resumen') renderResumen();
    };
  });
}

/*********** ENCUENTRO: GUARDAR ***********/
document.getElementById('encuentroForm').addEventListener('submit', async (e)=>{
  e.preventDefault();
  const discipulo_id = document.getElementById('selDiscipulo').value;
  const leccion_id = document.getElementById('selLeccion').value;
  const fecha = document.getElementById('inpFecha').value;
  const hora = document.getElementById('inpHora').value;
  const observaciones = document.getElementById('inpObs').value;

  if (!discipulo_id || !leccion_id || !fecha) {
    setText('saveMsg', 'Completá los campos obligatorios');
    return;
  }

  const r = await apiPost({
    action:'addEncuentro',
    discipulador_id: user.id,
    discipulo_id, leccion_id, fecha, hora, observaciones
  });

  if (!r.ok) { setText('saveMsg', r.error || 'Error al guardar'); return; }

  setText('saveMsg', 'Registro guardado ✅');
  (e.target).reset();
  await refreshHistorial();
  await refreshResumen();
});

/*********** HISTORIAL ***********/
async function refreshHistorial(){
  const r = await apiGet({ action:'listEncuentros', discipulador_id: user.id });
  encuentros = r.ok ? r.encuentros : [];
  console.log(r);
  renderHistorial();
}
function renderHistorial(){  
  const filter = document.getElementById('filterDisc').value || '';
  const tbody = document.getElementById('tbodyHist');
  tbody.innerHTML = '';

  const rows = encuentros.filter(e => !filter || String(e.discipulo_id) === String(filter));
  console.log(rows);
  for (const e of rows) {
    const tr = document.createElement('tr');
    const leccLabel = e.leccion_nro ? `${e.leccion_nro} - ${e.leccion_titulo}` : e.leccion_titulo || '';
    tr.innerHTML = `
      <td>${e.fecha || ''}</td>
      <td>${e.hora || ''}</td>
      <td>${e.discipulo_nombre || ''}</td>
      <td>${leccLabel}</td>
      <td>${(e.observaciones||'').slice(0,120)}</td>
      <td><button data-id="${e.id}" class="btnDel">Borrar</button></td>
    `;
    tbody.appendChild(tr);
  }
  tbody.querySelectorAll('.btnDel').forEach(btn=>{
    btn.onclick = async ()=>{
      if (!confirm('¿Borrar este encuentro?')) return;
      const id = btn.dataset.id;
      const r = await apiPost({ action:'deleteEncuentro', encuentro_id:id, discipulador_id:user.id });
      if (!r.ok) return alert(r.error || 'Error al borrar');
      await refreshHistorial();
      await refreshResumen();
    };
  });
}

/*********** RESUMEN ***********/
async function refreshResumen(){
  const r = await apiGet({ action:'resumen', discipulador_id: user.id });
  const data = r.ok ? r.resumen : [];
  renderResumen(data);
}
function renderResumen(data){
  if (!data) return;
  const tbody = document.getElementById('tbodyResumen');
  tbody.innerHTML = data.map(r=>`
    <tr>
      <td>${r.nombre}</td>
      <td>${r.completadas}</td>
      <td>${r.total}</td>
      <td>${r.ultima_fecha || ''}</td>
    </tr>
  `).join('');
}
