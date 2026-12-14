// Estados válidos según la planilla Tecnotrans
const ESTADOS = [
  { code: '-', label: '-' },
  { code: 'R', label: 'R' },
  { code: 'RA', label: 'RA' },
  { code: 'V', label: 'V' },
  { code: 'VTN', label: 'VTN' },
  { code: 'A', label: 'A' }
];

// Datos exactos extraídos de la planilla compartida (Municipalidad de Malvinas Argentinas
const PLAN_EJEMPLO = {
  header: {
    idNum: '7',
    modelo: 'Tecnotrans F6',
    direccion: '',
    cantMovs: 3,
    fasesUso: 4,
    puerta: 'No',
    habilitacion: 'Plan Fijo',
    sincronismo: 66,
    espera: 27,
    numPlan: 1,
    relevamiento: 'Gomez Ivan',
    fecha: ''
  },
  fasesDesc: [
    '',
    '',
    '',
    '',
    '',
    '',
    '',
    ''
  ],
  movimientos: [
    { estados: ['RA', 'RA', 'R', 'R', '-', '-', '-', '-'], tiempo: 2 },
    { estados: ['V', 'V', 'R', 'R', '-', '-', '-', '-'], tiempo: 37 },
    { estados: ['VTN', 'VTN', 'R', 'R', '-', '-', '-', '-'], tiempo: 5 },
    { estados: ['A', 'A', 'R', 'R', '-', '-', '-', '-'], tiempo: 3 },
    { estados: ['R', 'R', 'R', 'R', '-', '-', '-', '-'], tiempo: 2 },
    { estados: ['R', 'R', 'R', 'V', '-', '-', '-', '-'], tiempo: 10 },
    { estados: ['R', 'R', 'R', 'VTN', '-', '-', '-', '-'], tiempo: 5 },
    { estados: ['R', 'R', 'R', 'R', '-', '-', '-', '-'], tiempo: 1 },
    { estados: ['R', 'R', 'RA', 'R', '-', '-', '-', '-'], tiempo: 2 },
    { estados: ['R', 'R', 'V', 'R', '-', '-', '-', '-'], tiempo: 15 },
    { estados: ['R', 'R', 'VTN', 'R', '-', '-', '-', '-'], tiempo: 5 },
    { estados: ['R', 'R', 'A', 'R', '-', '-', '-', '-'], tiempo: 3 }
  ]
};

// Estado de la aplicación
let movimientos = [];
let fasesDesc = new Array(8).fill('');

// Variables de simulación
let simInterval = null;
let blinkInterval = null;
let isRunning = false;
let isPaused = false;
let currentRowIndex = 0;
let secondsLeftInRow = 0;
let elapsedCycleSeconds = 0;
let blinkState = true;

// Inicialización al cargar la página
document.addEventListener('DOMContentLoaded', () => {
  construirTablaDescripciones();
  construirSemaforosUI();
  cargarDatos(PLAN_EJEMPLO);
  vincularEventos();
});

// 1. Genera los 8 campos de descripción de F1 a F8
function construirTablaDescripciones() {
  const tbody = document.getElementById('fasesDescTable');
  tbody.innerHTML = '';
  for (let i = 0; i < 8; i++) {
    const tr = document.createElement('tr');
    tr.innerHTML = `
      <td>Descripción Fase ${i + 1}:</td>
      <td><input type="text" id="desc_f_${i}" placeholder="Sin asignar"></td>
    `;
    tr.querySelector('input').addEventListener('input', (e) => {
      fasesDesc[i] = e.target.value;
      actualizarEtiquetasSemaforos();
    });
    tbody.appendChild(tr);
  }
}

// 2. Genera los 8 semáforos visuales (Rojo, Amarillo, Verde)
function construirSemaforosUI() {
  const grid = document.getElementById('simLightsGrid');
  grid.innerHTML = '';
  for (let i = 0; i < 8; i++) {
    const unit = document.createElement('div');
    unit.className = 'traffic-unit';
    unit.id = `unit_f_${i}`;
    unit.innerHTML = `
      <div class="phase-badge">F${i + 1}</div>
      <div class="phase-desc-label" id="sim_desc_${i}">-</div>
      <div class="housing">
        <div class="bulb red" id="bulb_r_${i}"></div>
        <div class="bulb yellow" id="bulb_y_${i}"></div>
        <div class="bulb green" id="bulb_g_${i}"></div>
      </div>
      <div class="state-tag" id="sim_tag_${i}">-</div>
    `;
    grid.appendChild(unit);
  }
}

// 3. Renderiza la tabla de movimientos
function renderizarTablaMovimientos() {
  const tbody = document.getElementById('planBody');
  tbody.innerHTML = '';

  movimientos.forEach((mov, rowIdx) => {
    const tr = document.createElement('tr');
    tr.id = `mov_row_${rowIdx}`;

    const tdNum = document.createElement('td');
    tdNum.innerHTML = `<strong>${rowIdx + 1}</strong>`;
    tr.appendChild(tdNum);

    for (let f = 0; f < 8; f++) {
      const td = document.createElement('td');
      const select = document.createElement('select');
      const estadoActual = mov.estados[f] || '-';
      select.className = `state-select ${obtenerClaseEstado(estadoActual)}`;

      ESTADOS.forEach(est => {
        const opt = document.createElement('option');
        opt.value = est.code;
        opt.textContent = est.label;
        if (est.code === estadoActual) opt.selected = true;
        select.appendChild(opt);
      });

      select.addEventListener('change', (e) => {
        const val = e.target.value;
        movimientos[rowIdx].estados[f] = val;
        select.className = `state-select ${obtenerClaseEstado(val)}`;
        if (!isRunning) aplicarEstadosSemaforos(movimientos[0]?.estados || []);
      });

      td.appendChild(select);
      tr.appendChild(td);
    }

    const tdTime = document.createElement('td');
    const inputTime = document.createElement('input');
    inputTime.type = 'number';
    inputTime.min = '1';
    inputTime.max = '999';
    inputTime.className = 'time-input';
    inputTime.value = mov.tiempo;
    inputTime.addEventListener('input', (e) => {
      const val = parseInt(e.target.value, 10);
      movimientos[rowIdx].tiempo = isNaN(val) || val < 1 ? 1 : val;
      actualizarTiempoCiclo();
    });
    tdTime.appendChild(inputTime);
    tr.appendChild(tdTime);

    const tdDel = document.createElement('td');
    const btnDel = document.createElement('button');
    btnDel.className = 'btn-danger';
    btnDel.textContent = '✕';
    btnDel.title = 'Eliminar movimiento';
    btnDel.addEventListener('click', () => {
      if (movimientos.length <= 1) return alert('Debe haber al menos un movimiento.');
      detenerSimulacion();
      movimientos.splice(rowIdx, 1);
      renderizarTablaMovimientos();
      actualizarTiempoCiclo();
    });
    tdDel.appendChild(btnDel);
    tr.appendChild(tdDel);

    tbody.appendChild(tr);
  });

  actualizarTiempoCiclo();
  if (!isRunning && movimientos.length > 0) {
    aplicarEstadosSemaforos(movimientos[0].estados);
  }
}

function obtenerClaseEstado(code) {
  if (code === '-') return 'st-OFF';
  return `st-${code}`;
}

// 4. Cálculo automático del Tiempo de Ciclo (TC)
function actualizarTiempoCiclo() {
  const tc = movimientos.reduce((acc, m) => acc + (Number(m.tiempo) || 0), 0);
  document.getElementById('totalCycleCell').textContent = tc;
  if (!isRunning) {
    document.getElementById('simCycleProgress').textContent = `0 / ${tc}s`;
  }
  return tc;
}

// 5. Lógica de encendido de luces en los 8 semáforos
function aplicarEstadosSemaforos(estadosFila) {
  const fasesEnUso = parseInt(document.getElementById('fasesUso').value, 10) || 8;

  for (let i = 0; i < 8; i++) {
    const estado = estadosFila[i] || '-';
    const unit = document.getElementById(`unit_f_${i}`);
    const rBulb = document.getElementById(`bulb_r_${i}`);
    const yBulb = document.getElementById(`bulb_y_${i}`);
    const gBulb = document.getElementById(`bulb_g_${i}`);
    const tag = document.getElementById(`sim_tag_${i}`);

    unit.classList.toggle('disabled-phase', i >= fasesEnUso);
    tag.textContent = estado;

    rBulb.classList.remove('on');
    yBulb.classList.remove('on');
    gBulb.classList.remove('on');

    switch (estado) {
      case 'R':
        rBulb.classList.add('on');
        break;
      case 'A':
        yBulb.classList.add('on');
        break;
      case 'V':
        gBulb.classList.add('on');
        break;
      case 'RA':
        rBulb.classList.add('on');
        yBulb.classList.add('on');
        break;
      case 'VTN':
        if (blinkState) gBulb.classList.add('on');
        break;
      default:
        break;
    }
  }
}

function actualizarEtiquetasSemaforos() {
  for (let i = 0; i < 8; i++) {
    const desc = fasesDesc[i]?.trim();
    document.getElementById(`sim_desc_${i}`).textContent = desc || 'Sin asignar';
  }
}

// 6. Motor de Simulación en Tiempo Real
function iniciarSimulacion() {
  if (movimientos.length === 0) return;

  if (!isPaused) {
    currentRowIndex = 0;
    secondsLeftInRow = movimientos[0].tiempo;
    elapsedCycleSeconds = 0;
  }

  isRunning = true;
  isPaused = false;
  blinkState = true;

  document.getElementById('btnPlay').disabled = true;
  document.getElementById('btnPause').disabled = false;
  document.getElementById('simStatusText').textContent = 'Ejecutando';
  document.getElementById('simStatusText').style.color = '#4ade80';

  actualizarVistaSimulacion();

  clearInterval(blinkInterval);
  blinkInterval = setInterval(() => {
    blinkState = !blinkState;
    if (movimientos[currentRowIndex]) {
      aplicarEstadosSemaforos(movimientos[currentRowIndex].estados);
    }
  }, 500);

  clearInterval(simInterval);
  simInterval = setInterval(() => {
    secondsLeftInRow--;
    elapsedCycleSeconds++;

    if (secondsLeftInRow <= 0) {
      currentRowIndex++;
      if (currentRowIndex >= movimientos.length) {
        currentRowIndex = 0;
        elapsedCycleSeconds = 0;
      }
      secondsLeftInRow = movimientos[currentRowIndex].tiempo;
      blinkState = true;
    }

    actualizarVistaSimulacion();
  }, 1000);
}

function pausarSimulacion() {
  if (!isRunning) return;
  isRunning = false;
  isPaused = true;
  clearInterval(simInterval);
  clearInterval(blinkInterval);

  document.getElementById('btnPlay').disabled = false;
  document.getElementById('btnPause').disabled = true;
  document.getElementById('simStatusText').textContent = 'Pausado';
  document.getElementById('simStatusText').style.color = '#facc15';
}

function detenerSimulacion() {
  isRunning = false;
  isPaused = false;
  currentRowIndex = 0;
  elapsedCycleSeconds = 0;
  blinkState = true;

  clearInterval(simInterval);
  clearInterval(blinkInterval);

  document.getElementById('btnPlay').disabled = false;
  document.getElementById('btnPause').disabled = true;
  document.getElementById('simStatusText').textContent = 'Detenido';
  document.getElementById('simStatusText').style.color = '#f8fafc';
  document.getElementById('simCurrentMov').textContent = '-';
  document.getElementById('simRemainingTime').textContent = '0s';

  const tc = actualizarTiempoCiclo();
  document.getElementById('simCycleProgress').textContent = `0 / ${tc}s`;

  document.querySelectorAll('#planBody tr').forEach(tr => tr.classList.remove('active-row'));
  if (movimientos.length > 0) {
    aplicarEstadosSemaforos(movimientos[0].estados);
  }
}

function actualizarVistaSimulacion() {
  const tc = actualizarTiempoCiclo();
  const movActual = movimientos[currentRowIndex];
  if (!movActual) return;

  document.querySelectorAll('#planBody tr').forEach((tr, idx) => {
    tr.classList.toggle('active-row', idx === currentRowIndex);
  });

  document.getElementById('simCurrentMov').textContent = `#${currentRowIndex + 1}`;
  document.getElementById('simRemainingTime').textContent = `${secondsLeftInRow}s`;
  document.getElementById('simCycleProgress').textContent = `${elapsedCycleSeconds} / ${tc}s`;

  aplicarEstadosSemaforos(movActual.estados);
}

// 7. Carga, Exportación e Importación en Excel (.xlsx) con diseño idéntico a la foto
function cargarDatos(data) {
  detenerSimulacion();

  const h = data.header;
  document.getElementById('idNum').value = h.idNum ?? '';
  document.getElementById('modelo').value = h.modelo || 'Tecnotrans F6';
  document.getElementById('direccion').value = h.direccion || '';
  document.getElementById('cantMovs').value = h.cantMovs || 1;
  document.getElementById('fasesUso').value = h.fasesUso || 4;
  document.getElementById('puerta').value = h.puerta || 'No';
  document.getElementById('habilitacion').value = h.habilitacion || 'Plan Fijo';
  document.getElementById('sincronismo').value = h.sincronismo ?? 0;
  document.getElementById('espera').value = h.espera ?? 0;
  document.getElementById('numPlan').value = h.numPlan || 1;
  document.getElementById('relevamiento').value = h.relevamiento || '';
  document.getElementById('fecha').value = h.fecha || '';

  fasesDesc = [...(data.fasesDesc || new Array(8).fill(''))];
  for (let i = 0; i < 8; i++) {
    document.getElementById(`desc_f_${i}`).value = fasesDesc[i] || '';
  }
  actualizarEtiquetasSemaforos();

  movimientos = JSON.parse(JSON.stringify(data.movimientos || []));
  renderizarTablaMovimientos();
}

function exportarExcel() {
  if (typeof XLSX === 'undefined') {
    return alert('No se pudo cargar la librería de Excel. Verificá tu conexión a internet.');
  }

  const h = {
    idNum: document.getElementById('idNum').value,
    modelo: document.getElementById('modelo').value,
    direccion: document.getElementById('direccion').value,
    cantMovs: parseInt(document.getElementById('cantMovs').value, 10) || 0,
    fasesUso: parseInt(document.getElementById('fasesUso').value, 10) || 4,
    puerta: document.getElementById('puerta').value,
    habilitacion: document.getElementById('habilitacion').value,
    sincronismo: parseInt(document.getElementById('sincronismo').value, 10) || 0,
    espera: parseInt(document.getElementById('espera').value, 10) || 0,
    numPlan: parseInt(document.getElementById('numPlan').value, 10) || 1,
    relevamiento: document.getElementById('relevamiento').value,
    fecha: document.getElementById('fecha').value
  };

  // Paleta de colores idéntica a la planilla impresa (celeste institucional + amarillo sincronismo)
  const borderThin = { style: 'thin', color: { rgb: '5A7D9A' } };
  const allBorders = { top: borderThin, bottom: borderThin, left: borderThin, right: borderThin };

  const stBanner = {
    font: { name: 'Calibri', sz: 11, bold: true, color: { rgb: '0F172A' } },
    fill: { fgColor: { rgb: '9BC2E6' } },
    alignment: { horizontal: 'center', vertical: 'center' },
    border: allBorders
  };

  const stSectionHeader = {
    font: { name: 'Calibri', sz: 10, bold: true, color: { rgb: '0F172A' } },
    fill: { fgColor: { rgb: '9BC2E6' } },
    alignment: { horizontal: 'center', vertical: 'center' },
    border: allBorders
  };

  const stLabelLeft = {
    font: { name: 'Calibri', sz: 10, bold: false, color: { rgb: '0F172A' } },
    fill: { fgColor: { rgb: 'D9E1F2' } },
    alignment: { horizontal: 'left', vertical: 'center', indent: 1 },
    border: allBorders
  };

  const stLabelBoldLeft = {
    font: { name: 'Calibri', sz: 10, bold: true, color: { rgb: '0F172A' } },
    fill: { fgColor: { rgb: 'D9E1F2' } },
    alignment: { horizontal: 'left', vertical: 'center', indent: 1 },
    border: allBorders
  };

  const stValueCenter = {
    font: { name: 'Calibri', sz: 10, bold: false, color: { rgb: '0F172A' } },
    fill: { fgColor: { rgb: 'D9E1F2' } },
    alignment: { horizontal: 'center', vertical: 'center' },
    border: allBorders
  };

  const stValueYellow = {
    font: { name: 'Calibri', sz: 10, bold: true, color: { rgb: '0F172A' } },
    fill: { fgColor: { rgb: 'FFE699' } },
    alignment: { horizontal: 'center', vertical: 'center' },
    border: allBorders
  };

  const stTableHeader = {
    font: { name: 'Calibri', sz: 10, bold: true, color: { rgb: '0F172A' } },
    fill: { fgColor: { rgb: '9BC2E6' } },
    alignment: { horizontal: 'center', vertical: 'center' },
    border: allBorders
  };

  const stRowIndex = {
    font: { name: 'Calibri', sz: 10, bold: true, color: { rgb: '0F172A' } },
    fill: { fgColor: { rgb: '9BC2E6' } },
    alignment: { horizontal: 'center', vertical: 'center' },
    border: allBorders
  };

  const stCellData = {
    font: { name: 'Calibri', sz: 10, bold: false, color: { rgb: '0F172A' } },
    fill: { fgColor: { rgb: 'D9E1F2' } },
    alignment: { horizontal: 'center', vertical: 'center' },
    border: allBorders
  };

  const stTCLabel = {
    font: { name: 'Calibri', sz: 11, bold: true, color: { rgb: '0F172A' } },
    fill: { fgColor: { rgb: '9BC2E6' } },
    alignment: { horizontal: 'center', vertical: 'center' },
    border: allBorders
  };

  const stTCValue = {
    font: { name: 'Calibri', sz: 12, bold: true, color: { rgb: '0F172A' } },
    fill: { fgColor: { rgb: '9BC2E6' } },
    alignment: { horizontal: 'center', vertical: 'center' },
    border: allBorders
  };

  const stFooter = {
    font: { name: 'Calibri', sz: 10, bold: true, color: { rgb: '0F172A' } },
    fill: { fgColor: { rgb: 'D9E1F2' } },
    alignment: { horizontal: 'center', vertical: 'center' },
    border: allBorders
  };

  // Construcción de la matriz de datos (10 columnas: A hasta J)
  const wsData = [
    ['MUNICIPALIDAD DE MALVINAS ARGENTINAS', '', '', '', '', '', '', '', '', ''],            // r: 0
    [],                                                                              // r: 1 (separador)
    ['REGISTRO DE PLANES DE TIEMPOS', '', '', '', '', '', '', '', '', ''],          // r: 2
    [],                                                                              // r: 3 (separador)
    ['ID N°', '', '', h.idNum, '', '', '', '', '', ''],                              // r: 4
    ['Modelo de Controlador', '', '', h.modelo, '', '', '', '', '', ''],             // r: 5
    ['Dirección', '', '', h.direccion, '', '', '', '', '', ''],                      // r: 6
    ['Cantidad de Movimientos Programados', '', '', h.cantMovs, '', '', '', '', '', ''], // r: 7
    ['Cantidad de Fases en Uso', '', '', h.fasesUso, '', '', '', '', '', ''],        // r: 8
    ['Detección apertura de puerta ?', '', '', h.puerta, '', '', '', '', '', ''],    // r: 9
    [],                                                                              // r: 10
    ['Fases', '', '', '', '', '', '', '', '', ''],                                   // r: 11
    ['Descripción de la Fase 1:', '', '', fasesDesc[0] || '', '', '', '', '', '', ''], // r: 12
    ['Descripción de la Fase 2:', '', '', fasesDesc[1] || '', '', '', '', '', '', ''], // r: 13
    ['Descripción de la Fase 3:', '', '', fasesDesc[2] || '', '', '', '', '', '', ''], // r: 14
    ['Descripción de la Fase 4:', '', '', fasesDesc[3] || '', '', '', '', '', '', ''], // r: 15
    ['Descripción de la Fase 5:', '', '', fasesDesc[4] || '', '', '', '', '', '', ''], // r: 16
    ['Descripción de la Fase 6:', '', '', fasesDesc[5] || '', '', '', '', '', '', ''], // r: 17
    ['Descripción de la Fase 7:', '', '', fasesDesc[6] || '', '', '', '', '', '', ''], // r: 18
    ['Descripción de la Fase 8:', '', '', fasesDesc[7] || '', '', '', '', '', '', ''], // r: 19
    [],                                                                              // r: 20
    ['Modo RTR', '', '', '', '', '', '', '', '', ''],                                // r: 21
    ['Habilitación', '', '', h.habilitacion, '', '', '', '', '', ''],                // r: 22
    ['Momento/Sincronismo:', '', '', h.sincronismo, '', '', '', '', '', ''],         // r: 23
    ['Espera:', '', '', h.espera, '', '', '', '', '', ''],                           // r: 24
    [],                                                                              // r: 25
    ['NUMERO DEL PLAN DE TIEMPOS:', '', '', '', '', '', '', '', '', h.numPlan],      // r: 26
    [],                                                                              // r: 27
    ['DETALLE DEL PLAN DE TIEMPOS', '', '', '', '', '', '', '', '', ''],            // r: 28
    ['I', 'F1', 'F2', 'F3', 'F4', 'F5', 'F6', 'F7', 'F8', 'T (Seg)']                 // r: 29
  ];

  const startMovRowIdx = wsData.length; // r: 30 (fila 31 en Excel)

  movimientos.forEach((mov, idx) => {
    const filaEstados = mov.estados.map(e => (e === '-' ? '' : e));
    wsData.push([idx + 1, ...filaEstados, Number(mov.tiempo) || 0]);
  });

  const endMovRowIdx = wsData.length - 1;
  const tcRowIdx = wsData.length;
  const tcTotal = actualizarTiempoCiclo();

  // Fila de TC con fórmula =SUM(J31:J42)
  wsData.push([
    '', '', '', '', '', '', '', '', 'TC',
    { t: 'n', v: tcTotal, f: `SUM(J${startMovRowIdx + 1}:J${endMovRowIdx + 1})` }
  ]);

  const spacerFooterIdx = wsData.length;
  wsData.push([]);

  const footerStartIdx = wsData.length;
  wsData.push(['RELEVAMIENTO', '', '', 'MODIFICACIÓN', '', '', 'PREPARO', '', '', '']);
  wsData.push([h.relevamiento, '', '', '', '', '', '', '', '', '']);
  wsData.push([`Fecha: ${h.fecha}`, '', '', 'Fecha:', '', '', 'Fecha:', '', '', '']);

  const ws = XLSX.utils.aoa_to_sheet(wsData);

  // Helper para aplicar un estilo a un rango de celdas
  const pintarRango = (r1, c1, r2, c2, estilo) => {
    for (let r = r1; r <= r2; r++) {
      for (let c = c1; c <= c2; c++) {
        const ref = XLSX.utils.encode_cell({ r, c });
        if (!ws[ref]) ws[ref] = { t: 's', v: '' };
        ws[ref].s = estilo;
      }
    }
  };

  // Aplicar estilos a encabezados y bloques superiores
  pintarRango(0, 0, 0, 9, stBanner);
  pintarRango(2, 0, 2, 9, stBanner);
  pintarRango(11, 0, 11, 9, stSectionHeader);
  pintarRango(21, 0, 21, 9, stSectionHeader);
  pintarRango(28, 0, 28, 9, stSectionHeader);

  // Filas de formulario (etiqueta A:C y valor D:J)
  const filasFormulario = [4, 5, 6, 7, 8, 9, 12, 13, 14, 15, 16, 17, 18, 19, 22, 23, 24];
  filasFormulario.forEach(r => {
    pintarRango(r, 0, r, 2, stLabelLeft);
    pintarRango(r, 3, r, 9, r === 23 ? stValueYellow : stValueCenter);
  });

  // Fila NUMERO DEL PLAN DE TIEMPOS
  pintarRango(26, 0, 26, 8, stLabelBoldLeft);
  pintarRango(26, 9, 26, 9, stValueCenter);

  // Cabecera de la tabla de tiempos (I, F1..F8, T (Seg))
  pintarRango(29, 0, 29, 9, stTableHeader);

  // Filas de movimientos
  for (let r = startMovRowIdx; r <= endMovRowIdx; r++) {
    pintarRango(r, 0, r, 0, stRowIndex);
    pintarRango(r, 1, r, 9, stCellData);
  }

  // Fila de TC
  pintarRango(tcRowIdx, 8, tcRowIdx, 8, stTCLabel);
  pintarRango(tcRowIdx, 9, tcRowIdx, 9, stTCValue);

  // Bloque de firmas inferior
  pintarRango(footerStartIdx, 0, footerStartIdx + 2, 9, stFooter);

  // Combinaciones de celdas (Merges)
  ws['!merges'] = [
    { s: { r: 0, c: 0 }, e: { r: 0, c: 9 } },
    { s: { r: 2, c: 0 }, e: { r: 2, c: 9 } },
    { s: { r: 11, c: 0 }, e: { r: 11, c: 9 } },
    { s: { r: 21, c: 0 }, e: { r: 21, c: 9 } },
    { s: { r: 26, c: 0 }, e: { r: 26, c: 8 } },
    { s: { r: 28, c: 0 }, e: { r: 28, c: 9 } },
    // Bloques de firmas (3 columnas cada uno + ajuste final)
    { s: { r: footerStartIdx, c: 0 }, e: { r: footerStartIdx, c: 2 } },
    { s: { r: footerStartIdx, c: 3 }, e: { r: footerStartIdx, c: 5 } },
    { s: { r: footerStartIdx, c: 6 }, e: { r: footerStartIdx, c: 9 } },
    { s: { r: footerStartIdx + 1, c: 0 }, e: { r: footerStartIdx + 1, c: 2 } },
    { s: { r: footerStartIdx + 1, c: 3 }, e: { r: footerStartIdx + 1, c: 5 } },
    { s: { r: footerStartIdx + 1, c: 6 }, e: { r: footerStartIdx + 1, c: 9 } },
    { s: { r: footerStartIdx + 2, c: 0 }, e: { r: footerStartIdx + 2, c: 2 } },
    { s: { r: footerStartIdx + 2, c: 3 }, e: { r: footerStartIdx + 2, c: 5 } },
    { s: { r: footerStartIdx + 2, c: 6 }, e: { r: footerStartIdx + 2, c: 9 } }
  ];

  filasFormulario.forEach(r => {
    ws['!merges'].push({ s: { r, c: 0 }, e: { r, c: 2 } });
    ws['!merges'].push({ s: { r, c: 3 }, e: { r, c: 9 } });
  });

  // Ancho de columnas y alto de filas para que quede listo para imprimir en A4 vertical
  ws['!cols'] = [
    { wch: 11 }, { wch: 11 }, { wch: 11 }, { wch: 11 }, { wch: 11 },
    { wch: 11 }, { wch: 11 }, { wch: 11 }, { wch: 11 }, { wch: 13 }
  ];

  ws['!rows'] = [];
  ws['!rows'][0] = { hpt: 24 };
  ws['!rows'][1] = { hpt: 8 };
  ws['!rows'][2] = { hpt: 22 };
  ws['!rows'][3] = { hpt: 8 };
  ws['!rows'][tcRowIdx] = { hpt: 22 };
  ws['!rows'][spacerFooterIdx] = { hpt: 10 };

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, `Plan_${h.numPlan}`);

  const nombreArchivo = `Plan_${h.numPlan}_${(h.direccion || 'Semaforo').replace(/\s+/g, '_')}.xlsx`;
  XLSX.writeFile(wb, nombreArchivo);
}

function importarExcel(file) {
  const reader = new FileReader();
  reader.onload = (e) => {
    try {
      const data = new Uint8Array(e.target.result);
      const wb = XLSX.read(data, { type: 'array' });
      const ws = wb.Sheets[wb.SheetNames[0]];
      const rows = XLSX.utils.sheet_to_json(ws, { header: 1, defval: '' });

      // Buscar dinámicamente la cabecera de la tabla de tiempos ('I', 'F1', 'F2'...)
      const tableHeaderIdx = rows.findIndex(r => String(r[0]).trim() === 'I' && String(r[1]).trim() === 'F1');
      if (tableHeaderIdx === -1) {
        return alert('El archivo Excel no tiene el formato de planilla Tecnotrans válido.');
      }

      const movsImportados = [];
      for (let i = tableHeaderIdx + 1; i < rows.length; i++) {
        const r = rows[i];
        if (String(r[8]).trim().toUpperCase() === 'TC') break;
        const tiempo = parseInt(r[9], 10);
        if (isNaN(tiempo) || tiempo <= 0) continue;

        const estados = [];
        for (let f = 1; f <= 8; f++) {
          const val = String(r[f] || '').trim().toUpperCase();
          estados.push(['R', 'RA', 'V', 'VTN', 'A'].includes(val) ? val : '-');
        }
        movsImportados.push({ estados, tiempo });
      }

      if (movsImportados.length === 0) {
        return alert('No se encontraron movimientos con tiempos válidos en el Excel.');
      }

      const buscarValor = (etiqueta) => {
        const fila = rows.find(r => String(r[0]).toLowerCase().includes(etiqueta.toLowerCase()));
        if (!fila) return '';
        return fila.slice(1).find(celda => celda !== '' && celda !== null && celda !== undefined) ?? '';
      };

      const descImportadas = [];
      for (let f = 1; f <= 8; f++) {
        descImportadas.push(String(buscarValor(`Descripción de la Fase ${f}`)));
      }

      const filaFecha = rows.find(r => String(r[0]).startsWith('Fecha:'));
      const fechaLimpiada = filaFecha ? String(filaFecha[0]).replace('Fecha:', '').trim() : '';
      const relIdx = rows.findIndex(r => String(r[0]).trim() === 'RELEVAMIENTO');

      cargarDatos({
        header: {
          idNum: String(buscarValor('ID N°')),
          modelo: String(buscarValor('Modelo de Controlador')) || 'Tecnotrans F6',
          direccion: String(buscarValor('Dirección')),
          cantMovs: parseInt(buscarValor('Cantidad de Movimientos'), 10) || movsImportados.length,
          fasesUso: parseInt(buscarValor('Cantidad de Fases en Uso'), 10) || 4,
          puerta: String(buscarValor('Detección apertura')) || 'No',
          habilitacion: String(buscarValor('Habilitación')) || 'Plan Fijo',
          sincronismo: parseInt(buscarValor('Momento/Sincronismo'), 10) || 0,
          espera: parseInt(buscarValor('Espera'), 10) || 0,
          numPlan: parseInt(buscarValor('NUMERO DEL PLAN'), 10) || 1,
          relevamiento: relIdx !== -1 && rows[relIdx + 1] ? String(rows[relIdx + 1][0] || '') : '',
          fecha: fechaLimpiada
        },
        fasesDesc: descImportadas,
        movimientos: movsImportados
      });
    } catch (err) {
      console.error(err);
      alert('Ocurrió un error al leer el archivo Excel.');
    }
  };
  reader.readAsArrayBuffer(file);
}

// 8. Eventos de botones
function vincularEventos() {
  document.getElementById('btnAddRow').addEventListener('click', () => {
    detenerSimulacion();
    movimientos.push({ estados: ['R', 'R', 'R', 'R', '-', '-', '-', '-'], tiempo: 5 });
    renderizarTablaMovimientos();
  });

  document.getElementById('btnLoadExample').addEventListener('click', () => {
    cargarDatos(PLAN_EJEMPLO);
  });

  document.getElementById('fasesUso').addEventListener('input', () => {
    if (!isRunning && movimientos.length > 0) {
      aplicarEstadosSemaforos(movimientos[0].estados);
    }
  });

  document.getElementById('btnPlay').addEventListener('click', iniciarSimulacion);
  document.getElementById('btnPause').addEventListener('click', pausarSimulacion);
  document.getElementById('btnStop').addEventListener('click', detenerSimulacion);
  document.getElementById('btnExport').addEventListener('click', exportarExcel);

  document.getElementById('btnImport').addEventListener('click', () => {
    document.getElementById('fileInput').click();
  });

  document.getElementById('fileInput').addEventListener('change', (e) => {
    const file = e.target.files[0];
    if (!file) return;
    importarExcel(file);
    e.target.value = '';
  });
}