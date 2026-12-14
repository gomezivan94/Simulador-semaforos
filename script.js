// Estados válidos según la planilla Tecnotrans
const ESTADOS = [
  { code: '-', label: '-' },
  { code: 'R', label: 'R' },
  { code: 'RA', label: 'RA' },
  { code: 'V', label: 'V' },
  { code: 'VTN', label: 'VTN' },
  { code: 'A', label: 'A' }
];

// Datos exactos extraídos de la planilla compartida (Municipalidad de San Miguel)
const PLAN_EJEMPLO = {
  header: {
    idNum: '7',
    modelo: '',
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

    // Número de movimiento (1, 2, 3...)
    const tdNum = document.createElement('td');
    tdNum.innerHTML = `<strong>${rowIdx + 1}</strong>`;
    tr.appendChild(tdNum);

    // Columnas F1 a F8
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

    // Columna T (Seg)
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

    // Botón eliminar fila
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

    // Atenuar visualmente las fases fuera de uso
    unit.classList.toggle('disabled-phase', i >= fasesEnUso);
    tag.textContent = estado;

    // Resetear luces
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

  // Intervalo de parpadeo para VTN (500ms)
  clearInterval(blinkInterval);
  blinkInterval = setInterval(() => {
    blinkState = !blinkState;
    if (movimientos[currentRowIndex]) {
      aplicarEstadosSemaforos(movimientos[currentRowIndex].estados);
    }
  }, 500);

  // Intervalo principal de 1 segundo por paso de tiempo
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

// 7. Carga, Exportación e Importación en Excel (.xlsx)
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

  // Construcción de filas siguiendo el diseño exacto de la planilla
  const wsData = [
    ['MUNICIPALIDAD DE MALVINAS ARGENTINAS'],                                              // Fila 1 (idx 0)
    ['REGISTRO DE PLANES DE TIEMPOS'],                                            // Fila 2 (idx 1)
    [],                                                                           // Fila 3 (idx 2)
    ['ID N°', '', '', h.idNum],                                                   // Fila 4 (idx 3)
    ['Modelo de Controlador', '', '', h.modelo],                                  // Fila 5 (idx 4)
    ['Dirección', '', '', h.direccion],                                           // Fila 6 (idx 5)
    ['Cantidad de Movimientos Programados', '', '', h.cantMovs],                  // Fila 7 (idx 6)
    ['Cantidad de Fases en Uso', '', '', h.fasesUso],                             // Fila 8 (idx 7)
    ['Detección apertura de puerta ?', '', '', h.puerta],                         // Fila 9 (idx 8)
    [],                                                                           // Fila 10 (idx 9)
    ['Fases'],                                                                    // Fila 11 (idx 10)
    ['Descripción de la Fase 1:', '', '', fasesDesc[0] || ''],                    // Fila 12 (idx 11)
    ['Descripción de la Fase 2:', '', '', fasesDesc[1] || ''],                    // Fila 13 (idx 12)
    ['Descripción de la Fase 3:', '', '', fasesDesc[2] || ''],                    // Fila 14 (idx 13)
    ['Descripción de la Fase 4:', '', '', fasesDesc[3] || ''],                    // Fila 15 (idx 14)
    ['Descripción de la Fase 5:', '', '', fasesDesc[4] || ''],                    // Fila 16 (idx 15)
    ['Descripción de la Fase 6:', '', '', fasesDesc[5] || ''],                    // Fila 17 (idx 16)
    ['Descripción de la Fase 7:', '', '', fasesDesc[6] || ''],                    // Fila 18 (idx 17)
    ['Descripción de la Fase 8:', '', '', fasesDesc[7] || ''],                    // Fila 19 (idx 18)
    [],                                                                           // Fila 20 (idx 19)
    ['Modo RTR'],                                                                 // Fila 21 (idx 20)
    ['Habilitación', '', '', h.habilitacion],                                     // Fila 22 (idx 21)
    ['Momento/Sincronismo:', '', '', h.sincronismo],                              // Fila 23 (idx 22)
    ['Espera:', '', '', h.espera],                                                // Fila 24 (idx 23)
    [],                                                                           // Fila 25 (idx 24)
    ['NUMERO DEL PLAN DE TIEMPOS:', '', '', '', '', '', '', '', '', h.numPlan],   // Fila 26 (idx 25)
    [],                                                                           // Fila 27 (idx 26)
    ['DETALLE DEL PLAN DE TIEMPOS'],                                              // Fila 28 (idx 27)
    ['I', 'F1', 'F2', 'F3', 'F4', 'F5', 'F6', 'F7', 'F8', 'T (Seg)']              // Fila 29 (idx 28)
  ];

  const startMovRowExcel = wsData.length + 1; // Fila 30 en Excel

  movimientos.forEach((mov, idx) => {
    const filaEstados = mov.estados.map(e => (e === '-' ? '' : e));
    wsData.push([idx + 1, ...filaEstados, Number(mov.tiempo) || 0]);
  });

  const endMovRowExcel = wsData.length;
  const tcTotal = actualizarTiempoCiclo();

  // Fila final con TC y fórmula dinámica de Excel =SUM(J30:J41)
  wsData.push(['', '', '', '', '', '', '', '', 'TC', { t: 'n', v: tcTotal, f: `SUM(J${startMovRowExcel}:J${endMovRowExcel})` }]);
  wsData.push([]);
  wsData.push(['RELEVAMIENTO', '', '', 'MODIFICACIÓN', '', '', 'PREPARO']);
  wsData.push([h.relevamiento, '', '', '', '', '', '']);
  wsData.push([`Fecha: ${h.fecha}`, '', '', 'Fecha:', '', '', 'Fecha:']);

  const ws = XLSX.utils.aoa_to_sheet(wsData);

  // Combinar celdas para imitar la estructura de la planilla
  ws['!merges'] = [
    { s: { r: 0, c: 0 }, e: { r: 0, c: 9 } },
    { s: { r: 1, c: 0 }, e: { r: 1, c: 9 } },
    { s: { r: 10, c: 0 }, e: { r: 10, c: 9 } },
    { s: { r: 20, c: 0 }, e: { r: 20, c: 9 } },
    { s: { r: 27, c: 0 }, e: { r: 27, c: 9 } }
  ];

  // Combinar etiquetas y valores en los bloques superiores (A:C y D:J)
  const filasBloqueSuperior = [3, 4, 5, 6, 7, 8, 11, 12, 13, 14, 15, 16, 17, 18, 21, 22, 23];
  filasBloqueSuperior.forEach(r => {
    ws['!merges'].push({ s: { r, c: 0 }, e: { r, c: 2 } });
    ws['!merges'].push({ s: { r, c: 3 }, e: { r, c: 9 } });
  });
  ws['!merges'].push({ s: { r: 25, c: 0 }, e: { r: 25, c: 8 } });

  // Ancho de columnas
  ws['!cols'] = [
    { wch: 12 }, { wch: 12 }, { wch: 12 }, { wch: 12 }, { wch: 12 },
    { wch: 12 }, { wch: 12 }, { wch: 12 }, { wch: 12 }, { wch: 14 }
  ];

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

      // Extraer movimientos hasta encontrar la fila 'TC' o el fin de los datos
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

      // Helper para leer campos de la cabecera por etiqueta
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
          relevamiento: rows[rows.findIndex(r => String(r[0]) === 'RELEVAMIENTO') + 1]?.[0] || '',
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