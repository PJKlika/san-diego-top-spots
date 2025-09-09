// main.js — hover a row => show that location on the live map
let gMap, gInfo;
const markersByKey = new Map(); // "lat,lng" -> { marker, name, description, lat, lng }
let hoverMarker = null;         // temp marker if no exact match (safety)

function norm(arr){
  // accept [lat,lng] or [lng,lat]; auto-fix if needed
  let [a,b] = arr||[];
  a = Number(a); b = Number(b);
  if (Math.abs(a) > 90 || Math.abs(b) > 180) return { lat: b, lng: a };
  return { lat: a, lng: b };
}
const keyFor = (lat,lng) => `${lat.toFixed(5)},${lng.toFixed(5)}`;

$(async function () {
  // 1) Wait for the Maps library (with the new bootloader you must importLibrary)
  if (!window.google || !google.maps?.importLibrary) {
    console.error('Google Maps bootloader not found or blocked.');
    return;
  }
  const { Map, InfoWindow } = await google.maps.importLibrary('maps');

  // 2) Bring up a map immediately so it never "disappears"
  gMap  = new Map(document.getElementById('map'), {
    center: { lat: 32.7157, lng: -117.1611 },
    zoom: 12
  });
  gInfo = new InfoWindow();

  // 3) Load data, build table, drop markers, wire hover
  $.getJSON('data.json')
    .done(spots => {
      buildTable(spots);   // adds data-lat/data-lng to each row
      placeMarkers(spots); // fills markersByKey
      wireHover();         // hover reads data-lat/lng from the row
      // smoke test: open first row's location once so you see it working
      const $first = $('#top-spots tbody tr.spot-row').first();
      if ($first.length) showRowOnMap($first);
      console.log('Ready:', {
        rows: $('#top-spots tbody tr.spot-row').length,
        markers: markersByKey.size
      });
    })
    .fail(err => console.error('Failed to load data.json', err));
});

function buildTable(spots){
  const $tbody = $('#top-spots tbody').empty();
  spots.forEach(s => {
    const { lat, lng } = norm(s.location);
    const url = `https://www.google.com/maps?q=${lat},${lng}`;

    // CRITICAL: store lat/lng on the row itself
    const $tr = $('<tr>', { class: 'spot-row', 'data-lat': lat, 'data-lng': lng });
    $('<td>').text(s.name).appendTo($tr);
    $('<td>').text(s.description).appendTo($tr);
    $('<td>').append($('<a>', {
      href: url, target: '_blank', rel: 'noopener',
      class: 'gmaps-btn', text: 'Open in Google Maps'
    })).appendTo($tr);

    $tbody.append($tr);
  });
}

function placeMarkers(spots){
  const bounds = new google.maps.LatLngBounds();

  spots.forEach(s => {
    const { lat, lng } = norm(s.location);
    const pos = { lat, lng };
    const marker = new google.maps.Marker({
      map: gMap, position: pos, title: s.name
    });

    const href = `https://www.google.com/maps?q=${lat},${lng}`;
    marker.addListener('click', () => {
      gInfo.setContent(
        `<strong>${s.name}</strong><br>${s.description}<br>
         <a href="${href}" target="_blank" rel="noopener">Open in Google Maps</a>`
      );
      gInfo.open(gMap, marker);
    });

    markersByKey.set(keyFor(lat,lng), { marker, name: s.name, description: s.description, lat, lng });
    bounds.extend(pos);
  });

  if (!bounds.isEmpty?.() || typeof bounds.isEmpty !== 'function') gMap.fitBounds(bounds);
  else if (!bounds.isEmpty()) gMap.fitBounds(bounds);
}

function wireHover(){
  const $tbody = $('#top-spots tbody');

  // Hover OR keyboard focus on a row or its link
  $tbody.on('mouseenter focusin', 'tr.spot-row, tr.spot-row a', function(){
    const $row = $(this).closest('tr.spot-row');
    showRowOnMap($row);
    $row.addClass('is-hovered');
  });

  $tbody.on('mouseleave focusout', 'tr.spot-row', function(){
    $(this).removeClass('is-hovered');
    // gInfo.close(); // uncomment if you want to close popup on leave
  });

  // Bonus: clicking a row also opens it on the map
  $tbody.on('click', 'tr.spot-row', function(e){
    // avoid hijacking clicks on the external link
    if ($(e.target).closest('a').length) return;
    showRowOnMap($(this));
  });
}

function showRowOnMap($row){
  const lat = Number($row.attr('data-lat'));
  const lng = Number($row.attr('data-lng'));
  if (Number.isNaN(lat) || Number.isNaN(lng)) return;

  const k = keyFor(lat,lng);
  let rec = markersByKey.get(k);

  if (!rec) {
    // If we somehow didn't pre-create a marker, use/move a temp one so you still see feedback
    if (!hoverMarker) {
      hoverMarker = new google.maps.Marker({ map: gMap, position: { lat, lng }, opacity: .95, zIndex: 9999 });
    } else {
      hoverMarker.setPosition({ lat, lng });
      hoverMarker.setOpacity(.95);
      hoverMarker.setZIndex(9999);
    }
    rec = { marker: hoverMarker, name: $row.children().eq(0).text(), description: $row.children().eq(1).text(), lat, lng };
  } else {
    // bring this marker to front
    markersByKey.forEach(m => m.marker.setZIndex(1));
    rec.marker.setZIndex(9999);
  }

  const name = rec.name ?? $row.children().eq(0).text();
  const desc = rec.description ?? $row.children().eq(1).text();
  const href = `https://www.google.com/maps?q=${lat},${lng}`;

  gInfo.setContent(
    `<strong>${name}</strong><br>${desc}<br>
     <a href="${href}" target="_blank" rel="noopener">Open in Google Maps</a>`
  );
  gInfo.open(gMap, rec.marker);
  gMap.panTo({ lat, lng });
}
