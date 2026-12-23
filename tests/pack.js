// node tests/pack.js   Wraps blender/models.glb as js/models.js so index.html also opens straight from disk
const fs = require('fs'), p = require('path').join(__dirname, '..');
fs.writeFileSync(p + '/js/models.js', '// Built from blender/models.glb by tests/pack.js\nwindow.MODELS_GLB="' + fs.readFileSync(p + '/blender/models.glb').toString('base64') + '";\n');
