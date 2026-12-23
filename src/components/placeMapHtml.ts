import { LEAFLET_CSS, LEAFLET_JS } from '../lib/leafletAssets';

/** A small Leaflet map with one pin, on free OpenStreetMap tiles (no key needed). */
export function placeMapHtml(pos: [number, number], label: string, color: string) {
  const safe = label.replace(/[<>&"]/g, '');
  return `<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no">
<style>${LEAFLET_CSS}
html,body,#map{margin:0;height:100%;width:100%;background:#F3EEE8}
.leaflet-control-attribution{font:10px system-ui;background:rgba(255,255,255,.85)!important}
.pin{width:34px;height:34px;border-radius:50% 50% 50% 0;transform:rotate(-45deg);background:${color};border:3px solid #fff;box-shadow:0 6px 16px rgba(0,0,0,.3)}
.tag{position:absolute;bottom:44px;left:50%;transform:translateX(-50%);white-space:nowrap;background:#fff;color:#1F1A22;padding:4px 9px;border-radius:8px;font:600 12px system-ui;box-shadow:0 4px 12px rgba(0,0,0,.18)}
</style></head><body><div id="map"></div>
<script>${LEAFLET_JS}</script>
<script>
var map=L.map('map',{zoomControl:true,attributionControl:true,scrollWheelZoom:false}).setView([${pos[0]},${pos[1]}],15);
L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{maxZoom:19,attribution:'&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'}).addTo(map);
L.marker([${pos[0]},${pos[1]}],{icon:L.divIcon({className:'',iconSize:[34,34],iconAnchor:[17,34],html:'<div style="position:relative"><div class="tag">${safe}</div><div class="pin"></div></div>'})}).addTo(map);
</script></body></html>`;
}
