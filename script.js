const deviceTypes = [
  { name: 'Program ROM', type: 'READ-ONLY MEMORY', icon: '▦', seed: 0x42 },
  { name: 'Working RAM', type: 'RANDOM-ACCESS MEMORY', icon: '▤', seed: 0xa5 },
  { name: 'I/O interface', type: 'INPUT / OUTPUT', icon: '⇄', seed: 0x31 },
  { name: 'Sensor module', type: 'PERIPHERAL', icon: '◉', seed: 0x76 },
  { name: 'Display', type: 'OUTPUT DEVICE', icon: '▣', seed: 0x5a }
];

const addressInput = document.getElementById('address-input');
const addressHelp = document.getElementById('address-help');
const deviceList = document.getElementById('device-list');
const gateInputs = document.getElementById('gate-inputs');
const gateSvg = document.getElementById('gate-svg');
const gateOutput = document.getElementById('gate-output');
const gateStatus = document.getElementById('gate-status');
const unmappedNote = document.getElementById('unmapped-note');
const readResult = document.getElementById('read-result');
const bitRow = document.getElementById('bit-row');
const addressBadge = document.getElementById('address-badge');
const readButton = document.getElementById('read-button');
const themeSwitch = document.getElementById('theme-switch');
const signalsTable = document.getElementById('signals-table');
const wiringContent = document.getElementById('wiring-content');
const deviceSizeInput = document.getElementById('device-size');
const wiringDescription = document.getElementById('wiring-description');
const bitsDescription = document.getElementById('bits-description');
const bitsHeader = document.getElementById('bits-header');
const selectBitLabel = document.getElementById('select-bit-label');
const localBitLabel = document.getElementById('local-bit-label');
const sequenceMode = document.getElementById('sequence-mode');
const sequenceDeviceRow = document.getElementById('sequence-device-row');
const sequenceDevice = document.getElementById('sequence-device');
const sequenceHelp = document.getElementById('sequence-help');
const sequenceToggle = document.getElementById('sequence-toggle');
const sequenceStatus = document.getElementById('sequence-status');

function setTheme(dark) {
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  themeSwitch.setAttribute('aria-checked', String(dark));
}

try {
  setTheme(localStorage.getItem('chip-select-theme') === 'dark');
} catch (error) {
  console.warn('Theme preference could not be loaded:', error);
  setTheme(false);
}

themeSwitch.addEventListener('click', () => {
  const dark = themeSwitch.getAttribute('aria-checked') !== 'true';
  setTheme(dark);
  try {
    localStorage.setItem('chip-select-theme', dark ? 'dark' : 'light');
  } catch (error) {
    console.warn('Theme preference could not be saved:', error);
  }
});

let address = 0x1000;
let inspectedDevice = 1;
let readByte = null;
let readDevice = -1;
let sequenceTimer = null;
let sequenceIndex = 1;
let sequenceOffset = 0;
let deviceSize = 4096;
let localBits = 12;
let devices = [];
let lastVisibleDevice = -1;

function configureDevices() {
  localBits = Math.log2(deviceSize);
  devices = Array.from({ length: 0x10000 / deviceSize }, (_, index) => ({
    ...(deviceTypes[index] || { name: `Device ${index + 1}`, type: 'MEMORY DEVICE', icon: '▦', seed: (index * 37) & 0xff }),
    start: index * deviceSize
  }));
  sequenceDevice.innerHTML = devices.map((device, index) => `<option value="${index}">${device.name}</option>`).join('');
  inspectedDevice = Math.floor(address / deviceSize);
  sequenceDevice.value = String(inspectedDevice);
  lastVisibleDevice = -1;
}

function hex(value, width) {
  return value.toString(16).toUpperCase().padStart(width, '0');
}

function clearRead() {
  readByte = null;
  readDevice = -1;
  readResult.innerHTML = '<span>DATA REGISTER</span><strong>— —</strong><small>Waiting for read</small>';
  readResult.classList.remove('has-data', 'read-error');
  renderSignals();
}

function renderSignals() {
  const activeIndex = Math.floor(address / deviceSize);
  renderWiring(activeIndex);
  const deviceIndices = devices.map((_, index) => index).reverse();
  const valueCell = (value, highlighted = value === 1) => `<td class="signal-value${highlighted ? ' high' : ''}${value === 'Z' || value === '—' ? ' floating' : ''}"><span>${value}</span></td>`;
  const section = label => `<tr class="signal-section"><th colspan="${devices.length + 2}" scope="colgroup">${label}</th></tr>`;
  const addressRows = (start, end) => Array.from({ length: start - end + 1 }, (_, index) => {
    const bit = start - index;
    const value = (address >> bit) & 1;
    return `<tr class="signal-row" data-address-line="${bit}"><th scope="row">A${bit}</th>${valueCell(value)}${deviceIndices.map(() => valueCell(bit >= localBits ? '—' : value)).join('')}</tr>`;
  }).join('');
  const chipSelectRow = `<tr class="signal-row chip-select-row"><th scope="row">CS</th>${valueCell('—')}${deviceIndices.map(index => valueCell(index === activeIndex ? 0 : 1, index === activeIndex)).join('')}</tr>`;
  const dataRows = Array.from({ length: 8 }, (_, index) => {
    const bit = 7 - index;
    const value = readByte === null ? '—' : (readByte >> bit) & 1;
    return `<tr class="signal-row" data-data-line="${bit}"><th scope="row">D${bit}</th>${valueCell(value)}${deviceIndices.map(deviceIndex => valueCell(deviceIndex === readDevice ? value : 'Z')).join('')}</tr>`;
  }).join('');
  signalsTable.style.minWidth = `${Math.max(690, (devices.length + 2) * 112)}px`;
  signalsTable.innerHTML = `<thead><tr><th scope="col">LINE</th><th scope="col">CPU</th>${deviceIndices.map(index => `<th scope="col">${devices[index].name}</th>`).join('')}</tr></thead><tbody>
    ${section(`DECODER INPUTS · A15–A${localBits} · CPU → DECODER`)}
    ${addressRows(15, localBits)}
    ${section('CHIP SELECT OUTPUTS · ACTIVE LOW')}
    ${chipSelectRow}
    ${section(`DEVICE ADDRESS INPUTS · A${localBits - 1}–A0 →`)}
    ${addressRows(localBits - 1, 0)}
    ${section('READ DATA · D7–D0 ←')}
    ${dataRows}
  </tbody>`;
}

function renderWiring(activeIndex) {
  const windowStart = Math.max(0, Math.min(activeIndex - 2, devices.length - 5));
  const indices = Array.from({ length: Math.min(5, devices.length) }, (_, index) => windowStart + index).reverse();
  wiringDescription.textContent = `A15–A${localBits} enter the decoder; A${localBits - 1}–A0 address each device. The diagram shows five of ${devices.length} devices around the selected address; all devices are listed above and in the table.`;
  const wireClass = value => value === null ? 'wire-z' : value ? 'wire-high' : 'wire-low';
  const wire = (path, value, attributes = '') => `<path class="wire ${wireClass(value)}" d="${path}" ${attributes}></path>`;
  const dot = (x, y, value) => `<circle class="wire-dot ${wireClass(value)}" cx="${x}" cy="${y}" r="2"></circle>`;
  const addressLines = Array.from({ length: 16 }, (_, index) => {
    const bit = 15 - index;
    const value = (address >> bit) & 1;
    const cpuY = 338 + index * 9;
    const label = `<text class="wire-bit-label" x="166" y="${cpuY + 3}">A${bit}=${value}</text>`;
    if (bit >= localBits) {
      return wire(`M160 ${cpuY}H400`, value, `data-wire-decoder-input="${bit}"`) + label;
    }
    const localIndex = localBits - 1 - bit;
    const x = 250 + localIndex * 6;
    const branches = indices.map((_, row) => {
      const y = 83 + row * 145 + localIndex * 7;
      const path = row === 2
        ? `M${x} ${y}H${340 + localIndex * 4}V${230 + localIndex * 5}H${710 + localIndex * 5}V${y}H800`
        : `M${x} ${y}H800`;
      return wire(path, value, `data-wire-address="${bit}"`) + dot(x, y, value);
    }).join('');
    return wire(`M160 ${cpuY}H${x} M${x} 83V740`, value) + dot(x, cpuY, value) + branches + label;
  }).join('');
  const chipSelectLines = indices.map((index, row) => {
    const selected = index === activeIndex;
    const sourceY = 375 + row * 18;
    const targetY = 65 + row * 145;
    const x = 590 + row * 18;
    return `<path class="wire ${selected ? 'wire-cs-active' : 'wire-high'}" data-wire-cs="${index}" d="M560 ${sourceY}H${x}V${targetY}H800"></path>
      <text class="wire-bit-label" x="750" y="${targetY - 5}">CS=${selected ? 0 : 1}</text>`;
  }).join('');
  const dataLines = Array.from({ length: 8 }, (_, index) => {
    const bit = 7 - index;
    const value = readByte === null ? null : (readByte >> bit) & 1;
    const x = 1120 + index * 6;
    const returnY = 790 + index * 8;
    const cpuX = 35 + index * 8;
    const branches = indices.map((deviceIndex, row) => {
      const y = 75 + row * 145 + index * 12;
      const output = deviceIndex === readDevice ? value : null;
      return wire(`M990 ${y}H${x}`, output, `data-wire-data="${bit}" data-wire-device="${deviceIndex}"`) + dot(x, y, value)
        + `<text class="wire-bit-label" x="997" y="${y - 2}">D${bit}=${output === null ? 'Z' : output}</text>`;
    }).join('');
    return wire(`M${x} 75V${returnY}H${cpuX}V490`, value, `data-wire-data-bus="${bit}"`) + branches;
  }).join('');
  const deviceBoxes = indices.map((index, row) => {
    const device = devices[index];
    const y = 50 + row * 145;
    const selected = index === activeIndex;
    return `<g class="wired-device${selected ? ' selected' : ''}">
      <rect x="800" y="${y}" width="190" height="125" rx="4"></rect>
      <text class="wired-device-name" x="895" y="${y + 25}" text-anchor="middle">${device.name}</text>
      <text class="wired-device-range" x="895" y="${y + 43}" text-anchor="middle">0x${hex(device.start, 4)} – 0x${hex(device.start + deviceSize - 1, 4)}</text>
      <text class="wired-device-detail" x="895" y="${y + 69}" text-anchor="middle">A${localBits - 1}–A0 → location</text>
      <text class="wired-device-state" x="895" y="${y + 101}" text-anchor="middle">${selected ? 'CS = 0 · SELECTED' : 'CS = 1 · NOT SELECTED'}</text>
    </g>`;
  }).join('');
  wiringContent.innerHTML = `<text class="wire-heading" x="250" y="25">${localBits} ADDRESS LINES →</text>
    <text class="wire-heading" x="1050" y="25">8 DATA LINES ←</text>
    ${addressLines}${chipSelectLines}${dataLines}
    <g class="wired-cpu"><rect x="20" y="330" width="140" height="160" rx="5"></rect>
      <text class="wired-cpu-title" x="90" y="371" text-anchor="middle">CPU</text>
      <text class="wired-cpu-detail" x="90" y="395" text-anchor="middle">ADDRESS</text>
      <text class="wired-cpu-value" x="90" y="414" text-anchor="middle">0x${hex(address, 4)}</text>
      <text class="wired-cpu-detail" x="90" y="440" text-anchor="middle">READ DATA</text>
      <text class="wired-cpu-value" x="90" y="459" text-anchor="middle">${readByte === null ? '—' : `0x${hex(readByte, 2)}`}</text>
    </g>
    <g class="wired-decoder"><rect x="400" y="310" width="160" height="180" rx="5"></rect>
      <text class="wired-decoder-title" x="480" y="327" text-anchor="middle">ADDRESS DECODER</text>
      ${Array.from({ length: 16 - localBits }, (_, index) => `<text class="wired-decoder-pin" x="410" y="${341 + index * 9}">A${15 - index}</text>`).join('')}
      ${indices.map((index, row) => `<text class="wired-decoder-pin" x="550" y="${378 + row * 18}" text-anchor="end">CS${index} = ${index === activeIndex ? 0 : 1}</text>`).join('')}
      <text class="wired-decoder-detail" x="480" y="475" text-anchor="middle">ACTIVE-LOW OUTPUTS</text>
    </g>${deviceBoxes}
    <text class="wire-heading" x="500" y="875">DATA RETURNS TO CPU ←</text>`;
}

function render() {
  const activeIndex = Math.floor(address / deviceSize);
  const inspected = devices[inspectedDevice];
  const isSelected = activeIndex === inspectedDevice;
  const selectBits = address >> localBits;
  const expectedBits = inspected.start >> localBits;
  const decoderBits = 16 - localBits;

  addressInput.value = hex(address, 4);
  addressInput.removeAttribute('aria-invalid');
  addressHelp.textContent = 'Enter a 4-digit hex address';
  addressBadge.textContent = `0x${hex(address, 4)}`;
  bitsDescription.textContent = `A ${deviceSize / 1024} KB device needs ${localBits} bits for its internal locations. The remaining ${decoderBits} bits select one of ${devices.length} devices.`;
  bitsHeader.style.gridTemplateColumns = `${decoderBits}fr ${localBits}fr`;
  selectBitLabel.textContent = `A15–A${localBits}`;
  localBitLabel.textContent = `A${localBits - 1}–A0`;
  readButton.disabled = false;
  sequenceToggle.disabled = false;

  deviceList.innerHTML = devices.map((device, index) => {
    const active = index === activeIndex;
    const inspectedClass = index === inspectedDevice ? ' inspected' : '';
    return `<button type="button" class="device-card${active ? ' selected' : ''}${inspectedClass}" data-device="${index}" aria-pressed="${index === inspectedDevice}">
      <span class="device-icon">${device.icon}</span>
      <span class="device-info"><span class="device-type">${device.type}</span><strong>${device.name}</strong><span class="device-range">0x${hex(device.start, 4)} – 0x${hex(device.start + deviceSize - 1, 4)} <b>·</b> ${deviceSize / 1024} KB</span></span>
      <span class="device-state">${active ? '<i></i> SELECTED' : 'CS HIGH'}</span>
    </button>`;
  }).reverse().join('');
  if (activeIndex !== lastVisibleDevice) {
    const selected = deviceList.querySelector('.device-card.selected');
    const listRect = deviceList.getBoundingClientRect();
    const selectedRect = selected.getBoundingClientRect();
    if (selectedRect.top < listRect.top || selectedRect.bottom > listRect.bottom) {
      deviceList.scrollTop += selectedRect.top - listRect.top;
    }
    lastVisibleDevice = activeIndex;
  }

  const inputBits = Array.from({ length: decoderBits }, (_, index) => decoderBits - index - 1);
  gateInputs.innerHTML = inputBits.map(bit => {
    const actual = (selectBits >> bit) & 1;
    const expected = (expectedBits >> bit) & 1;
    const matchedInput = expected ? actual : 1 - actual;
    const description = `A${bit + localBits}${expected ? '' : ', inverted'}: NAND input ${matchedInput ? 'high' : 'low'}`;
    return `<div aria-label="${description}"><span>A${bit + localBits}</span><span class="gate-input-indicator${expected ? '' : ' not-bubble'}${matchedInput ? ' on' : ''}" aria-hidden="true"></span></div>`;
  }).join('');
  const gateHeight = decoderBits * 25;
  const middle = gateHeight / 2;
  gateSvg.setAttribute('viewBox', `0 0 110 ${gateHeight}`);
  gateSvg.style.height = `${gateHeight}px`;
  gateSvg.setAttribute('aria-label', `${decoderBits}-input NAND gate`);
  gateSvg.innerHTML = inputBits.map((bit, index) => {
    const matched = ((selectBits >> bit) & 1) === ((expectedBits >> bit) & 1);
    return `<path class="gate-wire gate-input-wire${matched ? ' on' : ''}" data-gate-bit="${bit + localBits}" d="M0 ${index * 25 + 12.5}H24"></path>`;
  }).join('') + `<path class="gate-shape" d="M24 4 H52 C78 4 91 ${middle - 25} 91 ${middle} S78 ${gateHeight - 4} 52 ${gateHeight - 4} H24 Z"></path>
    <circle class="gate-shape" cx="96" cy="${middle}" r="5"></circle>
    <path class="gate-wire output-wire" d="M101 ${middle}H110"></path>
    <text x="54" y="${middle + 4}" text-anchor="middle">NAND</text>`;
  gateOutput.textContent = isSelected ? '0' : '1';
  gateOutput.classList.toggle('on', isSelected);
  gateStatus.innerHTML = isSelected
    ? `<span class="status-dot"></span> All inputs are 1 <b>→</b> ${inspected.name} enabled`
    : `<span class="status-dot inactive"></span> Inputs do not all match <b>→</b> ${inspected.name} disabled`;
  unmappedNote.textContent = `${devices.length} devices cover the full address space. Scroll to see all devices.`;

  bitRow.innerHTML = Array.from({ length: 16 }, (_, index) => {
    const bit = 15 - index;
    const value = (address >> bit) & 1;
    return `<button type="button" class="bit ${bit >= localBits ? 'select-bit' : ''} ${value ? 'bit-on' : ''}" data-bit="${bit}" aria-label="A${bit}, currently ${value}. Toggle bit."><span>${value}</span><small>A${bit}</small></button>`;
  }).join('');
  renderSignals();
}

addressInput.addEventListener('focus', stopSequence);
deviceList.addEventListener('focusin', stopSequence);
bitRow.addEventListener('focusin', stopSequence);

addressInput.addEventListener('input', () => {
  const value = addressInput.value.trim();
  clearRead();
  if (!/^[0-9a-fA-F]{1,4}$/.test(value)) {
    addressInput.setAttribute('aria-invalid', 'true');
    addressHelp.textContent = 'Use 1–4 hexadecimal digits (0–9, A–F).';
    readButton.disabled = true;
    sequenceToggle.disabled = true;
    return;
  }
  address = parseInt(value, 16);
  const activeIndex = Math.floor(address / deviceSize);
  if (activeIndex !== -1) {
    inspectedDevice = activeIndex;
    sequenceDevice.value = String(activeIndex);
  }
  // Keep the user's text and caret intact while typing.
  const caret = addressInput.selectionStart;
  render();
  addressInput.value = value.toUpperCase();
  addressInput.setSelectionRange(caret, caret);
});

addressInput.addEventListener('blur', () => {
  if (addressInput.getAttribute('aria-invalid') !== 'true') addressInput.value = hex(address, 4);
});

deviceList.addEventListener('click', event => {
  const button = event.target.closest('[data-device]');
  if (!button) return;
  inspectedDevice = Number(button.dataset.device);
  sequenceDevice.value = String(inspectedDevice);
  address = devices[inspectedDevice].start;
  clearRead();
  render();
});

bitRow.addEventListener('click', event => {
  const button = event.target.closest('[data-bit]');
  if (!button) return;
  address ^= 1 << Number(button.dataset.bit);
  const activeIndex = Math.floor(address / deviceSize);
  if (activeIndex !== -1) {
    inspectedDevice = activeIndex;
    sequenceDevice.value = String(activeIndex);
  }
  clearRead();
  render();
  bitRow.querySelector(`[data-bit="${button.dataset.bit}"]`).focus();
});

function readAddress() {
  const device = devices[Math.floor(address / deviceSize)];
  if (!device) {
    readResult.innerHTML = '<span>DATA REGISTER</span><strong>— —</strong><small>No device responds</small>';
    readResult.classList.add('read-error');
    readResult.classList.remove('has-data');
    return;
  }
  const offset = address - device.start;
  // Deterministic sample data makes the same location return the same byte.
  const byte = (device.seed + offset * 37 + (offset >> 4)) & 0xff;
  readByte = byte;
  readDevice = devices.indexOf(device);
  readResult.innerHTML = `<span>DATA REGISTER</span><strong>0x${hex(byte, 2)}</strong><small>Read from ${device.name} · offset 0x${hex(offset, 3)}</small>`;
  readResult.classList.add('has-data');
  readResult.classList.remove('read-error');
  renderSignals();
}

readButton.addEventListener('click', () => {
  stopSequence();
  readAddress();
});

function stopSequence() {
  if (sequenceTimer === null) return;
  clearInterval(sequenceTimer);
  sequenceTimer = null;
  sequenceToggle.innerHTML = 'Start sequence <span aria-hidden="true">▶</span>';
  sequenceStatus.textContent = 'Stopped';
  readResult.setAttribute('aria-live', 'polite');
}

function sequenceStep() {
  let nextIndex;
  let offset;
  if (sequenceMode.value === 'random') {
    nextIndex = Math.floor(Math.random() * devices.length);
    offset = Math.floor(Math.random() * deviceSize);
  } else {
    nextIndex = sequenceIndex;
    offset = sequenceOffset;
    sequenceOffset = (sequenceOffset + 1) % deviceSize;
    if (sequenceOffset === 0) sequenceIndex = (sequenceIndex + 1) % devices.length;
    sequenceDevice.value = String(nextIndex);
  }
  address = devices[nextIndex].start + offset;
  inspectedDevice = nextIndex;
  clearRead();
  render();
  readAddress();
}

sequenceMode.addEventListener('change', () => {
  stopSequence();
  sequenceDeviceRow.hidden = sequenceMode.value !== 'sequential';
  sequenceHelp.textContent = sequenceMode.value === 'random'
    ? 'Randomly chooses a device and an address within it.'
    : 'Reads consecutive addresses across devices, wrapping to the first device after the last.';
});

sequenceDevice.addEventListener('change', stopSequence);

sequenceToggle.addEventListener('click', () => {
  if (sequenceTimer !== null) {
    stopSequence();
    return;
  }
  sequenceToggle.innerHTML = 'Stop sequence <span aria-hidden="true">■</span>';
  sequenceStatus.textContent = 'Running · one read every 1.2 seconds';
  readResult.setAttribute('aria-live', 'off');
  if (sequenceMode.value === 'sequential') {
    sequenceIndex = Number(sequenceDevice.value);
    const start = devices[sequenceIndex].start;
    sequenceOffset = address >= start && address < start + deviceSize ? address - start : 0;
  }
  sequenceStep();
  sequenceTimer = setInterval(sequenceStep, 1200);
});

deviceSizeInput.addEventListener('change', () => {
  stopSequence();
  deviceSize = Number(deviceSizeInput.value);
  configureDevices();
  clearRead();
  render();
});

document.getElementById('reset-button').addEventListener('click', () => {
  stopSequence();
  address = 0x1000;
  inspectedDevice = Math.floor(address / deviceSize);
  sequenceDevice.value = String(inspectedDevice);
  clearRead();
  render();
});

configureDevices();
render();
