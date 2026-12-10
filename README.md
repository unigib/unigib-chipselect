# Chip Select Lab

An interactive computer architecture learning app for the University of Gibraltar's CSS45102 class. Explore how a CPU uses an address decoder and active-low chip-select signals to read from devices sharing a bus.

## Getting started

1. Download or clone this repository.
2. Open [index.html](./index.html) in a modern browser with JavaScript enabled.
3. Enter an address in the processor's **Address register**, then select **Read data**.

No installation, build step, or server is required. The app uses locally supplied code and images; its Google Fonts require an internet connection and fall back to system fonts if unavailable.

## Learning goals

- Split a 16-bit address into device-selection and device-local address bits.
- Follow a decoder's active-low chip-select outputs.
- See how a selected device returns data on a shared 8-bit bus.
- Observe what happens at device boundaries and unmapped addresses.

## Address map

The CPU has a 16-bit address bus, covering `0x0000` to `0xFFFF`. Each device occupies 4 KB (4,096 byte addresses):

| Device | Address range | A15-A12 |
| --- | --- | --- |
| Program ROM | `0x0000`-`0x0FFF` | `0000` |
| Working RAM | `0x1000`-`0x1FFF` | `0001` |
| I/O interface | `0x2000`-`0x2FFF` | `0010` |
| Sensor module | `0x3000`-`0x3FFF` | `0011` |
| Display | `0x4000`-`0x4FFF` | `0100` |

Addresses `0x5000`-`0xFFFF` are unmapped. No displayed device is selected for these addresses, and a read reports that no device responds.

The upper four bits, **A15-A12**, feed the decoder. The lower 12 bits, **A11-A0**, identify the offset within each 4 KB device. For example, `0x2345` selects the I/O interface and local offset `0x345`.

## Using the lab

### Set an address and read

1. In the processor card, enter one to four hexadecimal digits (`0`-`9`, `A`-`F`). The `0x` prefix is displayed separately, so do not type it.
2. Watch the selected device, decoder, wiring, and signal table update. Invalid or empty input disables reading and automated sequences; the diagram retains the last valid address.
3. Select **Read data**. The data register shows the returned byte and local offset. The data lines update to show its eight bits.

Alternatively, click a device to jump to the beginning of its range, or click an individual bit in **Anatomy of an address** to toggle it. Changing the address clears the previous read.

The data is simulated, not actual ROM, RAM, sensor, or display contents. Each device and offset produce a deterministic sample byte, so repeating the same read gives the same result. This lab models reads only; it does not write memory or operate real hardware.

### Automated reads

Choose a mode in the processor card and select **Start sequence**. The first read happens immediately, followed by one read approximately every 1.2 seconds.

- **Sequential addresses:** Choose a starting device. If the current address is already in its range, the sequence starts there; otherwise it starts at the device's first address. Each read increments the address. It crosses device boundaries, for example `0x0FFF` to `0x1000`, and wraps from `0x4FFF` to `0x0000`.
- **Random addresses:** Each read independently chooses a mapped device and an offset within it. Consecutive choices can repeat.

Select **Stop sequence** to pause. Focusing the address field, a device, or an address-bit control also stops playback, as do a manual read, changing the mode or starting device, and resetting the lab. Starting a sequential sequence again uses the current address if it is in the selected starting device.

**Reset lab** stops playback, restores address `0x1000` and Working RAM, and clears the read result. It does not change the selected playback mode or theme.

## Understanding the displays

### Decoder and NAND gate

The decoder interprets A15-A12 and produces a separate chip-select (CS) signal for each mapped device. CS is **active low**: `0` selects a device; `1` leaves it unselected. A mapped address activates exactly one displayed output; an unmapped address leaves all displayed outputs high.

The single NAND gate illustrates the decoder output for the inspected device. Small circles mark inputs that are inverted before the NAND. Green inputs are high *after* any inversion. When all four NAND inputs are high, its output is low and the device is selected. When entering an unmapped address, the gate continues to illustrate the last inspected device and its output is high.

### Follow the wires

The wiring diagram shows A15-A12 going from the CPU to the decoder, A11-A0 shared with each device, one CS line per device, and eight data lines returning to the CPU.

- **Red, thicker line:** logic `1`.
- **Thin line:** logic `0`.
- **Green CS line:** active-low `0`, selecting that device.
- **Dashed data output:** high impedance (`Z`), meaning the device is not driving the data bus.
- **Dot:** connected wires. Crossings without dots are not connected.

After a read, the selected device drives the data lines; other devices remain at `Z`. The last read remains visible until the address changes. On a small screen, scroll the diagram horizontally.

### Signal table and address bits

**Every line, in real time** lists the CPU and device values for decoder inputs, CS outputs, local address inputs, and read data. A dash (`—`) indicates no direct connection or no read value; `Z` indicates a device is not driving the data bus. Scroll the table horizontally on smaller screens.

**Anatomy of an address** shows all 16 address bits. The first four select the device; the remaining 12 identify the local address. Toggle bits to see the other displays change.

## Suggested exercises

1. Enter `2345`, read data, and identify the selected device, its local offset, and the values of A15-A12.
2. Enter `0FFF`, start a sequential read, and observe the next address select Working RAM at `1000`.
3. Enter `5000` and read. Check the decoder's CS outputs and the data register.
4. Compare the NAND inputs for Program ROM and Display. Which inputs must be inverted for each device?

## Theme and accessibility

Use the **Dark mode** switch in the header to change themes. The browser stores this preference when local storage is available. Controls can be operated with a keyboard; the diagram and signal table have labels, and the table provides a text representation of the signals.

## Project files

- [index.html](./index.html): page structure and controls.
- [script.js](./script.js): simulation, address decoding, reads, and rendering.
- [styles.css](./styles.css): layout, themes, and responsive styles.
- [logo.png](./logo.png) and [favicon.ico](./favicon.ico): university branding and browser icon.
