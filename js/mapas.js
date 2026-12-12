// Ubicación en Google Maps para direcciones (empresa, clientes y proveedores).
// Si el administrador cargó una clave de Google Maps (Plataforma → Integraciones), se abre un mapa con
// búsqueda de la dirección y un marcador que se puede arrastrar. Sin clave, se ofrece un enlace a
// Google Maps (no se carga nada de Google en la página).
import { claveMaps, cargarGoogleMaps, enlaceMaps } from "./integraciones.js";
import { abrirModal, toast, icon } from "./ui.js";
import { esc } from "./utils.js";

const CENTRO_PY = { lat: -25.2867, lng: -57.647 }; // Asunción

// Google llama a esta función si la clave es inválida o no está autorizada para este sitio: se
// reemplazan los mapas por un aviso con enlace a Google Maps.
function avisoClaveInvalida() {
  document.querySelectorAll(".mapa-grande, .mapa-chico").forEach((div) => {
    const dir = div.closest(".modal-body")?.querySelector("[data-dir]")?.value || "";
    div.innerHTML = `<div class="alerta alerta-aviso">${icon("alert")}<span>La clave de Google Maps no es válida o no está autorizada para este sitio (revisala en Plataforma → Integraciones). <a href="${esc(enlaceMaps(dir))}" target="_blank" rel="noopener">Abrir en Google Maps</a></span></div>`;
  });
}
let clavRechazada = false;
window.gm_authFailure = () => {
  clavRechazada = true;
  // Google dibuja su propio cartel de error justo después: se reemplaza un instante más tarde.
  [200, 1200, 3000].forEach((ms) => setTimeout(avisoClaveInvalida, ms));
};

function numero(v) {
  const n = Number(String(v ?? "").replace(",", "."));
  return Number.isFinite(n) && v !== "" && v !== null ? n : null;
}

async function mapaEn(div, clave, { lat, lng, arrastrable = false, alMover } = {}) {
  if (clavRechazada) {
    setTimeout(avisoClaveInvalida, 0);
    throw new Error("La clave de Google Maps fue rechazada.");
  }
  const maps = await cargarGoogleMaps(clave);
  const { Map } = await maps.importLibrary("maps");
  const { Marker } = await maps.importLibrary("marker");
  const pos = lat != null && lng != null ? { lat, lng } : CENTRO_PY;
  const mapa = new Map(div, { center: pos, zoom: lat != null ? 16 : 12, mapTypeControl: false, streetViewControl: false, fullscreenControl: false });
  const marcador = new Marker({ map: mapa, position: pos, draggable: arrastrable });
  // Si Google rechaza la clave dibuja su cartel de error (.gm-err-container): se cambia por el nuestro.
  [1500, 4000, 8000].forEach((ms) =>
    setTimeout(() => {
      if (div.querySelector(".gm-err-container")) {
        clavRechazada = true;
        avisoClaveInvalida();
      }
    }, ms)
  );
  if (arrastrable) marcador.addListener("dragend", () => alMover?.(marcador.getPosition().toJSON()));
  return { maps, mapa, marcador };
}

/**
 * Abre el selector de ubicación. Devuelve { direccion, lat, lng } o null si se canceló.
 */
export async function elegirUbicacion(ctx, { direccion = "", ciudad = "", lat = null, lng = null } = {}) {
  const clave = await claveMaps(ctx);
  if (!clave) {
    window.open(enlaceMaps([direccion, ciudad, "Paraguay"].filter(Boolean).join(", "), lat, lng), "_blank", "noopener");
    toast("Para elegir la ubicación dentro del sistema, el administrador debe cargar una clave de Google Maps en Plataforma → Integraciones.", "info", 7000);
    return null;
  }
  return new Promise((resolve) => {
    let elegido = lat != null && lng != null ? { direccion, lat, lng } : null;
    let resuelto = false;
    const terminar = (v) => {
      if (!resuelto) {
        resuelto = true;
        resolve(v);
      }
    };
    const modal = abrirModal({
      titulo: "Ubicación en el mapa",
      ancho: "lg",
      contenido: `
        <div class="fila-busqueda-mapa"><input type="text" data-dir value="${esc([direccion, ciudad].filter(Boolean).join(", "))}" placeholder="Calle, número, ciudad"><button type="button" class="btn btn-secundario" data-buscar>${icon("search")}<span>Buscar</span></button></div>
        <div class="mapa-grande" data-mapa></div>
        <p class="ayuda" data-info>Buscá la dirección o arrastrá el marcador hasta el lugar exacto.</p>`,
      acciones: [
        { texto: "Cancelar" },
        {
          texto: "Usar esta ubicación",
          clase: "btn-primario",
          icono: "check",
          onClick: () => {
            if (!elegido) throw new Error("Buscá una dirección o mové el marcador.");
            terminar(elegido);
          },
        },
      ],
      alCerrar: () => terminar(null),
    });
    const cuerpo = modal.cuerpo;
    const div = cuerpo.querySelector("[data-mapa]");
    const info = cuerpo.querySelector("[data-info]");
    const input = cuerpo.querySelector("[data-dir]");
    (async () => {
      try {
        const { maps, mapa, marcador } = await mapaEn(div, clave, {
          lat,
          lng,
          arrastrable: true,
          alMover: async (p) => {
            elegido = { direccion: input.value.trim(), lat: p.lat, lng: p.lng };
            try {
              const { Geocoder } = await maps.importLibrary("geocoding");
              const r = await new Geocoder().geocode({ location: p });
              if (r.results?.[0]) {
                input.value = r.results[0].formatted_address;
                elegido.direccion = input.value;
              }
            } catch {
              /* sin geocodificación inversa: queda el texto escrito */
            }
            info.textContent = `Lat ${p.lat.toFixed(6)} · Lng ${p.lng.toFixed(6)}`;
          },
        });
        const buscar = async () => {
          const texto = input.value.trim();
          if (!texto) return;
          try {
            const { Geocoder } = await maps.importLibrary("geocoding");
            const r = await new Geocoder().geocode({ address: texto, region: "py", componentRestrictions: { country: "PY" } });
            const res = r.results?.[0];
            if (!res) throw new Error();
            const p = res.geometry.location.toJSON();
            mapa.setCenter(p);
            mapa.setZoom(17);
            marcador.setPosition(p);
            elegido = { direccion: res.formatted_address, lat: p.lat, lng: p.lng };
            input.value = res.formatted_address;
            info.textContent = `Lat ${p.lat.toFixed(6)} · Lng ${p.lng.toFixed(6)}`;
          } catch {
            info.textContent = "No se encontró esa dirección. Probá con calle y ciudad, o mové el marcador.";
          }
        };
        cuerpo.querySelector("[data-buscar]").addEventListener("click", buscar);
        input.addEventListener("keydown", (e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            buscar();
          }
        });
        if (lat == null && input.value) buscar();
      } catch (e) {
        div.innerHTML = `<div class="alerta alerta-aviso">${icon("alert")}<span>${esc(e.message || e)} <a href="${esc(enlaceMaps(input.value))}" target="_blank" rel="noopener">Abrir en Google Maps</a></span></div>`;
      }
    })();
  });
}

/**
 * Agrega al formulario un botón "Ubicar en el mapa", un enlace a Google Maps y un mapa chico si la
 * dirección ya tiene coordenadas. Usa los campos de nombre direccion, ciudad, lat y lng.
 */
export async function conectarUbicacion(form, ctx, { direccion = "direccion", ciudad = "ciudad", lat = "lat", lng = "lng" } = {}) {
  const inDir = form.querySelector(`[name="${direccion}"]`);
  const inLat = form.querySelector(`[name="${lat}"]`);
  const inLng = form.querySelector(`[name="${lng}"]`);
  if (!inDir || !inLat || !inLng) return;
  const inCiudad = form.querySelector(`[name="${ciudad}"]`);
  const zona = document.createElement("div");
  zona.className = "campo span-full ubicacion-zona";
  inDir.closest(".campo")?.after(zona);
  const clave = await claveMaps(ctx).catch(() => "");
  const pintar = () => {
    const la = numero(inLat.value);
    const ln = numero(inLng.value);
    const url = enlaceMaps([inDir.value, inCiudad?.value, "Paraguay"].filter(Boolean).join(", "), la, ln);
    zona.innerHTML = `
      <div class="fila-botones">
        <button type="button" class="btn btn-secundario btn-chico" data-ubicar>${icon("map")}<span>${clave ? "Ubicar en el mapa" : "Buscar en Google Maps"}</span></button>
        ${inDir.value || la != null ? `<a class="btn btn-fantasma btn-chico" href="${esc(url)}" target="_blank" rel="noopener">${icon("link")}<span>Ver en Google Maps</span></a>` : ""}
      </div>
      ${clave && la != null && ln != null ? `<div class="mapa-chico" data-mini></div>` : ""}`;
    zona.querySelector("[data-ubicar]").addEventListener("click", async () => {
      const r = await elegirUbicacion(ctx, { direccion: inDir.value, ciudad: inCiudad?.value || "", lat: numero(inLat.value), lng: numero(inLng.value) });
      if (!r) return;
      inDir.value = r.direccion || inDir.value;
      inLat.value = r.lat.toFixed(6);
      inLng.value = r.lng.toFixed(6);
      pintar();
    });
    const mini = zona.querySelector("[data-mini]");
    if (mini) mapaEn(mini, clave, { lat: la, lng: ln }).catch(() => (mini.remove()));
  };
  pintar();
}

/** Campos de coordenadas para agregar a un formulario (renderCampos). */
export const CAMPOS_COORDENADAS = [
  { nombre: "lat", etiqueta: "Latitud", tipo: "numero", paso: "any", ayuda: "Se completa con «Ubicar en el mapa»." },
  { nombre: "lng", etiqueta: "Longitud", tipo: "numero", paso: "any" },
];
