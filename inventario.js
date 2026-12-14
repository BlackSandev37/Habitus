// Inventario de Habitus. El stock se calcula a partir del historial, así se puede fusionar entre dispositivos.
window.Inventario = (() => {
    const CLAVE = 'habitus_v6_inventario';
    let datos = { productos: [], historial: [] };
    try { datos = { ...datos, ...JSON.parse(localStorage.getItem(CLAVE)) }; } catch {}
    const $ = id => document.getElementById(id);
    const e = escaparHtml;
    const num = v => Math.round((Number(v) || 0) * 1000) / 1000;
    const activos = () => datos.productos.filter(p => !p.eliminado);
    const stock = id => num(datos.historial.filter(h => h.productoId === id && !h.anulado).reduce((s, h) => s + h.delta, 0));
    const bajo = p => stock(p.id) <= p.minimo;
    const campo = 'min-w-0 w-full bg-[#121214] border border-[#27272a] rounded-md p-2 text-sm text-white';
    const boton = 'bg-[#27272a] text-white text-xs font-bold px-3 py-2 rounded-md';
    let editando = null;
    const cuentas = () => [...new Set(['Personal', 'Negocio', ...(datos.cuentas || []), ...movimientos.map(m => m.cuenta).filter(Boolean)])];
    const cuentaDe = m => m.cuenta || (m.invId ? 'Negocio' : 'Personal');
    const opciones = sel => cuentas().map(c => `<option ${c === sel ? 'selected' : ''}>${e(c)}</option>`).join('');

    $('view-contabilidad').insertAdjacentHTML('afterend', `
    <div id="view-inventario" class="space-y-3 app-view hidden">
      <div class="bg-[#09090b] p-4 rounded-xl border border-[#18181b] space-y-2">
        <div class="flex justify-between"><h2 class="text-sm font-bold text-white">Inventario</h2><span id="inv-valor" class="text-sm text-[#a1a1aa]"></span></div>
        <input id="inv-nombre" class="${campo}" placeholder="Producto (ej. Harina)">
        <div class="grid grid-cols-2 gap-2">
          <input id="inv-unidad" class="${campo}" placeholder="Unidad (kg, u, l)">
          <input id="inv-categoria" class="${campo}" placeholder="Categoría">
          <input id="inv-inicial" type="number" min="0" step="any" class="${campo}" placeholder="Stock inicial">
          <input id="inv-minimo" type="number" min="0" step="any" class="${campo}" placeholder="Stock mínimo">
          <input id="inv-costo" type="number" min="0" step="any" class="${campo}" placeholder="Costo por unidad">
          <input id="inv-precio" type="number" min="0" step="any" class="${campo}" placeholder="Precio de venta">
        </div>
        <label class="block text-xs text-[#a1a1aa]">Sus finanzas van a<select id="inv-cuenta" class="${campo}"></select></label>
        <button id="inv-guardar" class="${boton} w-full">Guardar producto</button>
      </div>
      <input id="inv-buscar" class="${campo}" placeholder="Buscar por nombre o categoría">
      <label class="flex gap-2 text-xs text-[#a1a1aa]"><input id="inv-solo-bajo" type="checkbox">Solo stock bajo</label>
      <div id="inv-lista" class="space-y-2"></div>
      <details class="text-xs text-[#a1a1aa]"><summary>Historial reciente</summary><div id="inv-historial" class="space-y-1 mt-2"></div></details>
    </div>`);
    $('tab-personal').insertAdjacentHTML('beforebegin', `<button id="tab-inventario" class="flex flex-col items-center gap-1 text-[#52525b]"><span class="text-lg">📦</span><span class="text-[10px] font-medium">Stock</span></button>`);

    $('input-monto').parentElement.insertAdjacentHTML('beforebegin', `
      <label class="block text-xs text-[#a1a1aa]">Ver finanzas de<select id="cuenta-filtro" class="${campo}"></select></label>
      <div class="flex gap-2"><label class="flex-1 text-xs text-[#a1a1aa]">Registrar en<select id="cuenta-nueva" class="${campo}"></select></label><button id="cuenta-crear" class="${boton}">Nueva cuenta</button></div>`);
    function llenarCuentas() {
        const f = $('cuenta-filtro').value, n = $('cuenta-nueva').value || 'Personal', i = $('inv-cuenta').value || 'Negocio';
        $('cuenta-filtro').innerHTML = '<option value="">Todas las cuentas</option>' + opciones(f);
        $('cuenta-nueva').innerHTML = opciones(n);
        $('inv-cuenta').innerHTML = opciones(i);
    }
    $('cuenta-crear').onclick = () => {
        const nombre = prompt('Nombre de la cuenta')?.trim();
        if (!nombre) return;
        datos.cuentas = [...new Set([...(datos.cuentas || []), nombre])];
        llenarCuentas(); guardar();
    };
    $('cuenta-filtro').onchange = () => {
        if ($('cuenta-filtro').value) $('cuenta-nueva').value = $('cuenta-filtro').value;
        renderMovimientos();
    };
    $('movimientos-container').addEventListener('change', ev => {
        const m = movimientos.find(x => String(x.id) === ev.target.dataset.cuentaMov);
        if (!m) return;
        m.cuenta = ev.target.value;
        localStorage.setItem('habitus_v6_movimientos', JSON.stringify(movimientos));
        persistirEstado(); renderMovimientos();
    });

    function guardar() {
        localStorage.setItem(CLAVE, JSON.stringify(datos));
        persistirEstado();
        render();
    }
    function registrar(productoId, tipo, delta, extra = {}) {
        const h = { id: Date.now() + Math.random(), productoId, tipo, delta: num(delta), fecha: obtenerFechaLocalStr(obtenerFechaLocal()), ...extra };
        datos.historial.unshift(h);
        return h;
    }
    function render() {
        llenarCuentas();
        const texto = $('inv-buscar').value.toLowerCase();
        const lista = activos().filter(p => (p.nombre + ' ' + p.categoria).toLowerCase().includes(texto) && (!$('inv-solo-bajo').checked || bajo(p)));
        $('inv-valor').textContent = `Valor: $${activos().reduce((s, p) => s + stock(p.id) * p.costo, 0).toFixed(2)}`;
        $('inv-lista').innerHTML = lista.map(p => `
          <div class="bg-[#09090b] p-3 rounded-xl border ${bajo(p) ? 'border-amber-500' : 'border-[#18181b]'} space-y-2" data-id="${p.id}">
            <div class="flex justify-between text-sm text-white"><b>${e(p.nombre)}</b><span>${stock(p.id)} ${e(p.unidad)}</span></div>
            <div class="text-[11px] text-[#a1a1aa]">${e(p.categoria || 'Sin categoría')}, mínimo ${p.minimo}${bajo(p) ? ', stock bajo' : ''}</div>
            <div class="flex gap-2"><input type="number" min="0" step="any" class="${campo}" placeholder="Cantidad">
              <select class="${campo}"><option value="venta">Venta</option><option value="compra">Compra</option><option value="uso">Uso o merma</option><option value="ajuste">Conteo real</option></select>
              <button data-accion="mover" class="${boton}">OK</button></div>
            <select data-cuenta class="${campo}" aria-label="Cuenta">${opciones(p.cuenta || 'Negocio')}</select>
            <label class="flex gap-2 text-[11px] text-[#a1a1aa]"><input type="checkbox" checked>Registrar compra o venta en Dinero</label>
            <div class="flex gap-3 text-[11px] text-[#a1a1aa]"><button data-accion="editar">Editar</button><button data-accion="tarea">Crear tarea de reposición</button><button data-accion="borrar">Eliminar</button></div>
          </div>`).join('') || '<p class="text-xs text-[#a1a1aa]">No hay productos para mostrar. Agrega uno arriba.</p>';
        $('inv-historial').innerHTML = datos.historial.filter(h => !h.anulado).slice(0, 30).map(h => {
            const p = datos.productos.find(x => x.id === h.productoId);
            return `<div class="flex justify-between"><span>${h.fecha} ${e(p?.nombre || '')}: ${h.tipo} ${h.delta > 0 ? '+' : ''}${h.delta}</span><button data-anular="${h.id}">Deshacer</button></div>`;
        }).join('');
    }

    $('inv-guardar').onclick = () => {
        const nombre = $('inv-nombre').value.trim();
        if (!nombre) return alert('Escribe el nombre del producto.');
        const p = editando || { id: Date.now() };
        Object.assign(p, { nombre, unidad: $('inv-unidad').value.trim() || 'u', categoria: $('inv-categoria').value.trim(), cuenta: $('inv-cuenta').value, minimo: Math.max(0, num($('inv-minimo').value)), costo: Math.max(0, num($('inv-costo').value)), precio: Math.max(0, num($('inv-precio').value)), actualizado: Date.now() });
        if (!editando) {
            datos.productos.push(p);
            if (num($('inv-inicial').value) > 0) registrar(p.id, 'inicial', $('inv-inicial').value);
        }
        limpiar(); guardar();
    };
    function limpiar() {
        editando = null;
        ['nombre', 'unidad', 'categoria', 'inicial', 'minimo', 'costo', 'precio'].forEach(c => $('inv-' + c).value = '');
        $('inv-inicial').disabled = false;
    }
    function mover(p, tarjeta) {
        const [entrada, check] = tarjeta.querySelectorAll('input');
        const tipo = tarjeta.querySelector('select').value;
        const cant = num(entrada.value), actual = stock(p.id);
        if (entrada.value === '' || cant < 0 || (cant === 0 && tipo !== 'ajuste')) return alert('Escribe una cantidad válida.');
        if ((tipo === 'venta' || tipo === 'uso') && cant > actual) return alert(`Solo hay ${actual} ${p.unidad}.`);
        if (check.checked && (tipo === 'venta' || tipo === 'compra') && !(tipo === 'venta' ? p.precio : p.costo)) return alert('Edita el producto y pon su precio o costo, o desmarca el registro en Dinero.');
        const h = registrar(p.id, tipo, tipo === 'compra' ? cant : tipo === 'ajuste' ? cant - actual : -cant);
        const unitario = tipo === 'venta' ? p.precio : p.costo;
        const monto = Math.round(cant * unitario * 100) / 100;
        if (check.checked && (tipo === 'compra' || tipo === 'venta') && monto > 0) {
            movimientos.unshift({ id: Date.now(), monto, tipo: tipo === 'venta' ? 'ingreso' : 'gasto', concepto: `${tipo === 'venta' ? 'Venta' : 'Compra'}: ${p.nombre} (${cant} ${p.unidad})`, tag: '', cuenta: tarjeta.querySelector('[data-cuenta]').value, fecha: h.fecha, invId: h.id });
            h.movimientoId = movimientos[0].id;
            localStorage.setItem('habitus_v6_movimientos', JSON.stringify(movimientos));
            renderMovimientos();
        }
        guardar();
        if (bajo(p)) triggerNotificacion('Stock bajo', `${p.nombre}: quedan ${stock(p.id)} ${p.unidad}`, { tag: 'habitus-evento', permitirReemplazo: true });
    }
    function anular(h) {
        if (stock(h.productoId) - h.delta < 0) { alert('No se puede deshacer: el stock quedaría negativo.'); return false; }
        h.anulado = true;
        if (h.movimientoId) {
            movimientos = movimientos.filter(m => m.id !== h.movimientoId);
            localStorage.setItem('habitus_v6_movimientos', JSON.stringify(movimientos));
            renderMovimientos();
        }
        guardar();
        return true;
    }
    function crearTarea(p) {
        const hoy = obtenerFechaLocalStr(obtenerFechaLocal());
        (estructuraFechas[hoy] ||= []).push({ id: Date.now() + Math.random(), texto: `Reponer ${p.nombre}`, hora: null, completada: false, recurrente: false, origenId: null, fechaInicio: hoy });
        localStorage.setItem('habitus_v6_fechas', JSON.stringify(estructuraFechas));
        renderTareas(); renderCalendario(); sincronizarNotificacionWidget(); persistirEstado();
        alert('Tarea agregada a los hábitos de hoy.');
    }

    $('inv-lista').onclick = ev => {
        const accion = ev.target.dataset.accion;
        if (!accion) return;
        const tarjeta = ev.target.closest('[data-id]');
        const p = activos().find(x => x.id === Number(tarjeta.dataset.id));
        if (accion === 'mover') mover(p, tarjeta);
        if (accion === 'tarea') crearTarea(p);
        if (accion === 'borrar' && confirm(`¿Eliminar ${p.nombre}? El dinero ya registrado se conserva.`)) { p.eliminado = true; p.actualizado = Date.now(); guardar(); }
        if (accion === 'editar') {
            editando = p;
            ['nombre', 'unidad', 'categoria', 'minimo', 'costo', 'precio'].forEach(c => $('inv-' + c).value = p[c]);
            $('inv-inicial').disabled = true;
            $('inv-cuenta').value = p.cuenta || 'Negocio';
            $('inv-nombre').scrollIntoView({ behavior: 'smooth', block: 'center' });
        }
    };
    $('inv-historial').onclick = ev => {
        const h = datos.historial.find(x => String(x.id) === ev.target.dataset.anular);
        if (h) anular(h);
    };
    $('inv-buscar').oninput = $('inv-solo-bajo').onchange = render;
    render();
    renderMovimientos();

    return {
        cuentaDe,
        selectorCuenta: m => `<select data-cuenta-mov="${m.id}" aria-label="Cuenta del movimiento" class="bg-[#18181b] rounded text-[10px] text-[#a1a1aa] p-1">${opciones(cuentaDe(m))}</select>`,
        stockBajo: () => activos().filter(bajo).map(p => `${p.nombre}: ${stock(p.id)} ${p.unidad}`),
        estado: () => ({ inventario: datos }),
        // Al restaurar: gana la edición más reciente y lo anulado sigue anulado.
        fusionar(remoto) {
            const r = remoto.inventario || { productos: [], historial: [] };
            const unir = (a, b, elegir) => {
                const m = new Map(a.map(x => [x.id, x]));
                b.forEach(x => m.set(x.id, m.has(x.id) ? elegir(m.get(x.id), x) : x));
                return [...m.values()];
            };
            datos.productos = unir(datos.productos, r.productos, (l, x) => x.actualizado > l.actualizado ? x : l);
            datos.historial = unir(datos.historial, r.historial, (l, x) => ({ ...l, anulado: l.anulado || x.anulado })).sort((a, b) => b.id - a.id);
            datos.cuentas = [...new Set([...(datos.cuentas || []), ...(r.cuentas || [])])];
            const anulados = new Set(datos.historial.filter(h => h.anulado).map(h => h.id));
            movimientos = movimientos.filter(m => !anulados.has(m.invId));
            localStorage.setItem('habitus_v6_movimientos', JSON.stringify(movimientos));
            localStorage.setItem(CLAVE, JSON.stringify(datos));
            render();
        },
        // Borrar en Dinero una compra o venta también revierte el stock.
        alBorrarDinero(id) {
            const h = datos.historial.find(x => x.movimientoId === id && !x.anulado);
            if (!h) return false;
            anular(h);
            return true;
        }
    };
})();
