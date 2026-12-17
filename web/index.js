import init, { get_color_palette, mosaify } from './pkg/photo_mosaic.js';

const MAX_PALETTE_COLORS = 5;

const canvas = document.getElementById('main-frame');
const context = canvas.getContext('2d');
const fileInput = document.getElementById('upload-image');
const dropzone = document.getElementById('dropzone');
const tileSizeInput = document.getElementById('tile-size');
const tileSizeValue = document.getElementById('tile-size-value');
const saveButton = document.getElementById('save-mosaic');
const statusMessage = document.getElementById('status');
const imageName = document.getElementById('image-name');
const imageMeta = document.getElementById('image-meta');
const emptyState = document.getElementById('empty-state');
const palettePanel = document.getElementById('color-pallete');
const palettePlaceholder = document.getElementById('palette-placeholder');
const dominantColor = document.getElementById('dominant-color');
const paletteColors = document.getElementById('palette-colors');
const image = new Image();

let sourceImageData;
let sourceFileName = 'photo-mosaic';
let pendingFileName = 'photo-mosaic';
let renderFrame;
let activeObjectUrl;

image.onload = () => {
    const fileName = pendingFileName;
    releaseActiveObjectUrl();
    handleImageLoaded(fileName);
};

image.onerror = () => {
    releaseActiveObjectUrl();
    showStatus('Could not load that image. Try a different file.', 'error');
};

function releaseActiveObjectUrl() {
    if (activeObjectUrl) {
        URL.revokeObjectURL(activeObjectUrl);
        activeObjectUrl = undefined;
    }
}

function imageUpload(event) {
    const file = event.target.files[0];
    event.target.value = '';
    if (file) loadImageFile(file);
}

function loadImageFile(file) {
    if (file.type && !file.type.startsWith('image/')) {
        showStatus('Please choose an image file.', 'error');
        return;
    }

    pendingFileName = file.name || 'photo-mosaic';
    releaseActiveObjectUrl();
    activeObjectUrl = URL.createObjectURL(file);
    image.src = activeObjectUrl;
}

function handleImageLoaded(fileName) {
    try {
        showStatus('Processing image…');
        canvas.width = image.naturalWidth;
        canvas.height = image.naturalHeight;
        context.drawImage(image, 0, 0);

        sourceImageData = context.getImageData(0, 0, canvas.width, canvas.height);
        sourceFileName = fileName || 'photo-mosaic';
        const { data, width, height } = sourceImageData;
        const palette = get_color_palette(data, width, height, MAX_PALETTE_COLORS);

        showColorPalette(palette);
        renderMosaic();

        canvas.hidden = false;
        emptyState.hidden = true;
        imageName.hidden = false;
        imageName.textContent = `Loaded · ${sourceFileName}`;
        imageName.title = sourceFileName;
        imageMeta.hidden = false;
        imageMeta.textContent = `${canvas.width} × ${canvas.height} px`;
        showStatus('Mosaic ready. Adjust the size or save as PNG.', 'success');
    } catch (error) {
        console.error('Could not process the selected image:', error);
        sourceImageData = undefined;
        saveButton.disabled = true;
        canvas.hidden = true;
        emptyState.hidden = false;
        resetPalette();
        showStatus('Could not process that image. Try a different file.', 'error');
    }
}

function loadDroppedFile(event) {
    const file = event.dataTransfer?.files?.[0];
    if (file) loadImageFile(file);
}

function setupDropzone() {
    for (const type of ['dragenter', 'dragover']) {
        dropzone.addEventListener(type, (event) => {
            event.preventDefault();
            if (event.dataTransfer) event.dataTransfer.dropEffect = 'copy';
            dropzone.classList.add('is-dragging');
        });
    }

    for (const type of ['dragleave', 'dragend']) {
        dropzone.addEventListener(type, () => dropzone.classList.remove('is-dragging'));
    }

    dropzone.addEventListener('drop', (event) => {
        event.preventDefault();
        dropzone.classList.remove('is-dragging');
        loadDroppedFile(event);
    });

    window.addEventListener('dragover', (event) => event.preventDefault());
    window.addEventListener('drop', (event) => event.preventDefault());
}

function updateTileSizeDisplay() {
    const size = Number(tileSizeInput.value);
    const min = Number(tileSizeInput.min);
    const max = Number(tileSizeInput.max);
    const percent = ((size - min) / (max - min)) * 100;

    tileSizeValue.value = `${size} × ${size} px`;
    tileSizeInput.style.setProperty('--percent', `${percent}%`);
}

function updateTileSize() {
    updateTileSizeDisplay();

    if (renderFrame) cancelAnimationFrame(renderFrame);
    renderFrame = requestAnimationFrame(() => {
        renderFrame = undefined;
        renderMosaic();
    });
}

function renderMosaic() {
    if (!sourceImageData) return;

    try {
        const { data, width, height } = sourceImageData;
        const size = Number(tileSizeInput.value);
        const cells = mosaify(data, width, height, size, size);
        drawMosaic(cells);
        saveButton.disabled = false;
    } catch (error) {
        console.error('Could not generate the photo mosaic:', error);
        saveButton.disabled = true;
        showStatus('Could not generate the mosaic. Try a different size.', 'error');
    }
}

function saveMosaic() {
    if (!sourceImageData) return;
    saveButton.disabled = true;

    try {
        canvas.toBlob((blob) => {
            if (!blob) {
                saveButton.disabled = false;
                showStatus('Could not encode the mosaic as a PNG image.', 'error');
                console.error('Could not encode the photo mosaic as a PNG image.');
                return;
            }

            const filename = getMosaicFilename();
            const url = URL.createObjectURL(blob);
            const link = document.createElement('a');
            link.href = url;
            link.download = filename;
            document.body.appendChild(link);
            link.click();
            link.remove();
            setTimeout(() => URL.revokeObjectURL(url), 1000);
            saveButton.disabled = false;
            showStatus(`Saved ${filename}.`, 'success');
        }, 'image/png');
    } catch (error) {
        saveButton.disabled = false;
        showStatus('Could not save the photo mosaic.', 'error');
        console.error('Could not save the photo mosaic:', error);
    }
}

function getMosaicFilename() {
    const size = Number(tileSizeInput.value);
    const baseName = sourceFileName.replace(/\.[^./\\]+$/, '') || 'photo-mosaic';
    return `${baseName}-mosaic-${size}px.png`;
}

function drawMosaic(cells) {
    context.clearRect(0, 0, canvas.width, canvas.height);

    for (const { color, x, y, width, height } of cells) {
        context.fillStyle = toCssColor(color);
        context.beginPath();
        context.ellipse(
            x + width / 2,
            y + height / 2,
            width / 2,
            height / 2,
            0,
            0,
            Math.PI * 2,
        );
        context.fill();
    }
}

function toCssColor([r, g, b]) {
    return `rgb(${r}, ${g}, ${b})`;
}

function toHexColor([r, g, b]) {
    return `#${[r, g, b].map((value) => value.toString(16).padStart(2, '0')).join('')}`;
}

function readableTextColor([r, g, b]) {
    const luminance = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
    return luminance > 0.58 ? '#0b0e14' : '#f8fafc';
}

function copyColor(hex) {
    if (!navigator.clipboard?.writeText) return;
    navigator.clipboard.writeText(hex)
        .then(() => showStatus(`Copied ${hex} to clipboard.`, 'success'))
        .catch(() => showStatus(`Could not copy ${hex}.`, 'error'));
}

function resetPalette() {
    palettePanel.hidden = true;
    palettePlaceholder.hidden = false;
    palettePlaceholder.textContent = 'Upload an image to see its dominant colors.';
}

function showColorPalette(colors) {
    if (colors.length === 0) {
        palettePanel.hidden = true;
        palettePlaceholder.hidden = false;
        palettePlaceholder.textContent = 'No visible colors found in this image.';
        return;
    }

    const dominantHex = toHexColor(colors[0]);
    dominantColor.style.backgroundColor = toCssColor(colors[0]);
    dominantColor.style.color = readableTextColor(colors[0]);
    dominantColor.textContent = dominantHex;
    dominantColor.title = `Copy ${dominantHex}`;
    dominantColor.setAttribute('aria-label', `Dominant color ${dominantHex}. Click to copy.`);
    dominantColor.onclick = () => copyColor(dominantHex);

    paletteColors.replaceChildren();

    for (const color of colors) {
        const hex = toHexColor(color);
        const swatch = document.createElement('button');
        swatch.type = 'button';
        swatch.className = 'palette-colors';
        swatch.style.backgroundColor = toCssColor(color);
        swatch.style.color = readableTextColor(color);
        swatch.textContent = hex;
        swatch.title = `Copy ${hex}`;
        swatch.setAttribute('aria-label', `Palette color ${hex}. Click to copy.`);
        swatch.addEventListener('click', () => copyColor(hex));
        paletteColors.appendChild(swatch);
    }

    palettePlaceholder.hidden = true;
    palettePanel.hidden = false;
}

function showStatus(message, state = '') {
    statusMessage.textContent = message;
    statusMessage.dataset.state = state;
}

async function main() {
    fileInput.disabled = true;
    tileSizeInput.disabled = true;
    saveButton.disabled = true;
    updateTileSizeDisplay();

    await init();

    fileInput.disabled = false;
    tileSizeInput.disabled = false;
    fileInput.addEventListener('change', imageUpload);
    tileSizeInput.addEventListener('input', updateTileSize);
    saveButton.addEventListener('click', saveMosaic);
    setupDropzone();
}

main().catch((error) => {
    showStatus('Could not initialize WebAssembly. Reload the page and try again.', 'error');
    console.error('Could not initialize WebAssembly:', error);
});
