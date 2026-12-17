import init, { get_color_palette, mosaify } from './pkg/photo_mosaic.js';

const MAX_PALETTE_COLORS = 5;

const canvas = document.getElementById('main-frame');
const context = canvas.getContext('2d');
const fileInput = document.getElementById('upload-image');
const tileSizeInput = document.getElementById('tile-size');
const tileSizeValue = document.getElementById('tile-size-value');
const saveButton = document.getElementById('save-mosaic');
const image = new Image();

let sourceImageData;
let sourceFileName = 'photo-mosaic';
let renderFrame;

image.onload = () => {
    try {
        canvas.width = image.naturalWidth;
        canvas.height = image.naturalHeight;
        context.drawImage(image, 0, 0);

        sourceImageData = context.getImageData(0, 0, canvas.width, canvas.height);
        const { data, width, height } = sourceImageData;
        const palette = get_color_palette(data, width, height, MAX_PALETTE_COLORS);

        showColorPalette(palette);
        renderMosaic();
    } catch (error) {
        console.error('Could not process the selected image:', error);
    }
};

function imageUpload(event) {
    const file = event.target.files[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = () => {
        sourceFileName = file.name;
        image.src = reader.result;
    };
    reader.onerror = () => console.error('Could not read the selected image:', reader.error);
    reader.readAsDataURL(file);
}

function updateTileSize() {
    const size = Number(tileSizeInput.value);
    tileSizeValue.value = `${size} × ${size} px`;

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
    }
}

function saveMosaic() {
    if (!sourceImageData) return;
    saveButton.disabled = true;

    try {
        canvas.toBlob((blob) => {
            if (!blob) {
                saveButton.disabled = false;
                console.error('Could not encode the photo mosaic as a PNG image.');
                return;
            }

            const url = URL.createObjectURL(blob);
            const link = document.createElement('a');
            link.href = url;
            link.download = getMosaicFilename();
            document.body.appendChild(link);
            link.click();
            link.remove();
            setTimeout(() => URL.revokeObjectURL(url), 1000);
            saveButton.disabled = false;
        }, 'image/png');
    } catch (error) {
        saveButton.disabled = false;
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
        context.fillStyle = `rgb(${color[0]}, ${color[1]}, ${color[2]})`;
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

function showColorPalette(colors) {
    if (colors.length === 0) return;

    const toCssColor = ([r, g, b]) => `rgb(${r}, ${g}, ${b})`;
    document.getElementById('dominant-color').style.backgroundColor = toCssColor(colors[0]);

    const container = document.getElementById('palette-colors');
    container.replaceChildren();

    for (const color of colors) {
        const swatch = document.createElement('button');
        swatch.type = 'button';
        swatch.className = 'palette-colors';
        swatch.style.backgroundColor = toCssColor(color);
        swatch.title = toCssColor(color);
        container.appendChild(swatch);
    }

    document.getElementById('color-pallete').style.display = 'flex';
}

async function main() {
    fileInput.disabled = true;
    tileSizeInput.disabled = true;
    saveButton.disabled = true;
    await init();
    fileInput.disabled = false;
    tileSizeInput.disabled = false;
    fileInput.addEventListener('change', imageUpload);
    tileSizeInput.addEventListener('input', updateTileSize);
    saveButton.addEventListener('click', saveMosaic);
}

main().catch((error) => console.error('Could not initialize WebAssembly:', error));
