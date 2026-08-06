// Icon Generator Script
// This script helps generate PNG icons from the SVG logo
// Run this in browser console or use an online converter

const iconSizes = [16, 48, 128];

console.log('Icon Generation Instructions:');
console.log('1. Go to: https://www.svgtopng.com/ or https://cloudconvert.com/svg-to-png');
console.log('2. Upload: icons/logo.svg');
console.log('3. Download as PNG for each size:');
iconSizes.forEach(size => {
    console.log(`   - ${size}x${size}px → icons/icon${size}.png`);
});

// Alternative: Use Node.js with sharp library
/*
const sharp = require('sharp');
const fs = require('fs');

async function generateIcons() {
    const svg = fs.readFileSync('icons/logo.svg');
    
    for (const size of iconSizes) {
        await sharp(svg)
            .resize(size, size)
            .toFile(`icons/icon${size}.png`);
        console.log(`Generated icon${size}.png`);
    }
}

generateIcons();
*/