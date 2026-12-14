// Sincronización segura: primero lee GitHub, fusiona y solo sube si hay cambios. Recuerda lo borrado.
window.Respaldo = (() => {
    const K = 'habitus_v6_sync';
    let meta = { borrados: [], vistos: [] };
    try { meta = { ...meta, ...JSON.parse(localStorage.getItem(K)) }; } catch {}
    let ocupado = false, otra = false;
    const claves = () => [
        ...Object.entries(estructuraFechas).flatMap(([f, l]) => l.map(t => `t:${f}:${t.id}`)),
        ...listaIdeas.map(x => `i:${x.id}`), ...movimientos.map(x => `m:${x.id}`),
        ...tagsIdeas.map(x => `gi:${x}`), ...tagsMovimientos.map(x => `gm:${x}`)];
    function detectar() {
        const hay = new Set(claves()), b = new Set(meta.borrados);
        meta.vistos.forEach(k => hay.has(k) || b.add(k));
        hay.forEach(k => b.delete(k));
        meta = { borrados: [...b], vistos: [...hay] };
        localStorage.setItem(K, JSON.stringify(meta));
    }
    const estadoBase = obtenerEstadoCompleto;
    obtenerEstadoCompleto = () => ({ ...estadoBase(), borrados: meta.borrados });
    const firma = s => JSON.stringify({ ...s, actualizadoEn: 0 });

    function guardarTodo() {
        Object.entries({ fechas: estructuraFechas, ideas: listaIdeas, movimientos, tags_ideas: tagsIdeas, tags_movimientos: tagsMovimientos, notifs_logs: logsNotificacionesEnviadas })
            .forEach(([k, v]) => localStorage.setItem('habitus_v6_' + k, JSON.stringify(v)));
        localStorage.setItem('habitus_v6_racha', rachaActual);
        guardarBackupLocal();
    }
    function fusionar(r) {
        if (r?.version !== 1) throw new Error('Copia no compatible');
        detectar();
        const b = new Set([...meta.borrados, ...(r.borrados || [])]);
        const fr = r.estructuraFechas || {};
        new Set([...Object.keys(fr), ...Object.keys(estructuraFechas)]).forEach(f => {
            estructuraFechas[f] = fusionarLista(estructuraFechas[f] || [], fr[f] || []).filter(t => !b.has(`t:${f}:${t.id}`))
                .sort((x, y) => (x.hora || '23:59').localeCompare(y.hora || '23:59'));
        });
        listaIdeas = fusionarLista(listaIdeas, r.listaIdeas || []).filter(x => !b.has(`i:${x.id}`)).sort((x, y) => y.id - x.id);
        movimientos = fusionarLista(movimientos, r.movimientos || []).filter(x => !b.has(`m:${x.id}`)).sort((x, y) => y.id - x.id);
        tagsIdeas = [...new Set([...tagsIdeas, ...(r.tagsIdeas || [])])].filter(x => !b.has(`gi:${x}`));
        tagsMovimientos = [...new Set([...tagsMovimientos, ...(r.tagsMovimientos || [])])].filter(x => !b.has(`gm:${x}`));
        rachaActual = Math.max(rachaActual, Number(r.rachaActual) || 0);
        meta = { borrados: [...b], vistos: claves() };
        localStorage.setItem(K, JSON.stringify(meta));
        window.Inventario.fusionar(r);
        guardarTodo();
        actualizarOpcionesTags(); renderCalendario(); renderTareas(); renderIdeas(); renderMovimientos(); actualizarEstiloRachaVisual();
    }
    async function leer(archivo) {
        if (archivo.content) return JSON.parse(decodificarBase64(archivo.content));
        const r = await fetch(archivo.url, { cache: 'no-store', headers: { Accept: 'application/vnd.github.raw+json', Authorization: `Bearer ${tokenGithubActivo}` } });
        if (!r.ok) throw new Error(r.status);
        return r.json();
    }
    async function sincronizar() {
        if (!tokenGithubActivo) return;
        if (ocupado) { otra = true; return; }
        ocupado = true;
        try {
            const archivo = await obtenerBackupGithub(tokenGithubActivo);
            const remoto = archivo && await leer(archivo);
            if (remoto && firma(remoto) !== firma(obtenerEstadoCompleto())) fusionar(remoto);
            if (!remoto || firma(remoto) !== firma(obtenerEstadoCompleto())) {
                const res = await fetch(`https://api.github.com/repos/${GITHUB_REPOSITORIO}/contents/${GITHUB_ARCHIVO_BACKUP}`, {
                    method: 'PUT',
                    headers: { Accept: 'application/vnd.github+json', Authorization: `Bearer ${tokenGithubActivo}` },
                    body: JSON.stringify({ message: 'Backup de Habitus', content: codificarBase64(JSON.stringify(obtenerEstadoCompleto(), null, 2)), ...(archivo && { sha: archivo.sha }) })
                });
                if (!res.ok) throw new Error(res.status);
            }
            actualizarEstadoBackupGithub(`Sincronizado ${new Date().toLocaleTimeString('es-EC')}`);
        } catch (err) {
            actualizarEstadoBackupGithub(`Sin sincronizar (error ${err.message})`);
        } finally {
            ocupado = false;
            if (otra) { otra = false; sincronizar(); }
        }
    }
    persistirEstado = () => { detectar(); guardarBackupLocal(); sincronizar(); };
    sincronizarGithubAutomaticamente = sincronizar;
    btnSubirGithub.onclick = btnBajarGithub.onclick = () => {
        tokenGithubActivo = tokenGithub.value.trim();
        if (!tokenGithubActivo) return actualizarEstadoBackupGithub('Falta el token');
        if (recordarTokenGithub.checked) localStorage.setItem(CLAVE_TOKEN_GITHUB, tokenGithubActivo);
        else localStorage.removeItem(CLAVE_TOKEN_GITHUB);
        sincronizar();
    };

    function descargar(nombre, texto, tipo) {
        const a = document.createElement('a');
        a.href = URL.createObjectURL(new Blob([texto], { type: tipo }));
        a.download = nombre; a.click();
    }
    const boton = 'bg-[#27272a] text-white font-bold px-3 py-2 rounded-md';
    document.getElementById('view-personal').insertAdjacentHTML('beforeend', `
      <div class="bg-[#09090b] p-4 rounded-xl border border-[#18181b] flex flex-wrap gap-2 text-xs">
        <button id="exp-json" class="${boton}">Descargar copia</button>
        <button id="exp-csv" class="${boton}">Finanzas para Excel</button>
        <label class="${boton}">Importar copia<input id="imp-json" type="file" accept=".json" hidden></label>
      </div>`);
    const fecha = () => obtenerFechaLocalStr(obtenerFechaLocal());
    document.getElementById('exp-json').onclick = () => descargar(`habitus-${fecha()}.json`, JSON.stringify(obtenerEstadoCompleto(), null, 2), 'application/json');
    document.getElementById('exp-csv').onclick = () => {
        const celda = v => `"${String(v).replace(/^[=+\-@]/, "'$&").replace(/"/g, '""')}"`;
        const filas = movimientos.map(m => [m.fecha, m.tipo, window.Inventario.cuentaDe(m), m.concepto, m.tag || '', m.monto.toFixed(2).replace('.', ',')].map(celda).join(';'));
        descargar(`finanzas-${fecha()}.csv`, '\ufeff' + ['Fecha;Tipo;Cuenta;Concepto;Tag;Monto', ...filas].join('\n'), 'text/csv');
    };
    document.getElementById('imp-json').onchange = async ev => {
        try {
            const copia = JSON.parse(await ev.target.files[0].text());
            detectar(); meta.borrados = []; copia.borrados = [];
            fusionar(copia); persistirEstado(); alert('Copia importada.');
        } catch { alert('Ese archivo no es una copia válida de Habitus.'); }
        ev.target.value = '';
    };
    setTimeout(sincronizar);
    window.addEventListener('online', sincronizar);
    return { sincronizar };
})();
