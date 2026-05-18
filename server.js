const http = require('http');
const fs = require('fs');
const path = require('path');

const PORT = 3000;
const DATA_FILE = path.join(__dirname, 'data.json');

// Initialisation du fichier de données s'il n'existe pas
if (!fs.existsSync(DATA_FILE)) {
    const initialData = {
        avions: [],
        trains: [],
        logements: [],
        norvege: {
            autopass: false,
            ferrypay: false,
            travelMonth: "janvier",
            checklist: {
                "Sous-vêtements thermiques en laine mérinos": false,
                "Veste imperméable et coupe-vent (Gore-Tex)": false,
                "Chaussures de randonnée imperméables": false,
                "Bonnet, gants et écharpe chaud": false,
                "Gourde isotherme": false,
                "Application Aurora Alerts installée": false
            }
        }
    };
    fs.writeFileSync(DATA_FILE, JSON.stringify(initialData, null, 2), 'utf8');
}

const server = http.createServer((req, res) => {
    // Gestion des en-têtes CORS
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

    if (req.method === 'OPTIONS') {
        res.writeHead(200);
        res.end();
        return;
    }

    // API: Lire les données
    if (req.url === '/api/data' && req.method === 'GET') {
        fs.readFile(DATA_FILE, 'utf8', (err, data) => {
            if (err) {
                res.writeHead(500, { 'Content-Type': 'application/json' });
                res.end(JSON.stringify({ error: 'Erreur de lecture' }));
                return;
            }
            res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
            res.end(data);
        });
        return;
    }

    // API: Sauvegarder les données
    if (req.url === '/api/data' && req.method === 'POST') {
        let body = '';
        req.on('data', chunk => { body += chunk.toString(); });
        req.on('end', () => {
            try {
                const parsedData = JSON.parse(body);
                fs.writeFile(DATA_FILE, JSON.stringify(parsedData, null, 2), 'utf8', (err) => {
                    if (err) {
                        res.writeHead(500, { 'Content-Type': 'application/json' });
                        res.end(JSON.stringify({ error: 'Erreur écriture' }));
                        return;
                    }
                    res.writeHead(200, { 'Content-Type': 'application/json' });
                    res.end(JSON.stringify({ success: true }));
                });
            } catch (e) {
                res.writeHead(400, { 'Content-Type': 'application/json' });
                res.end(JSON.stringify({ error: 'JSON invalide.' }));
            }
        });
        return;
    }

    // Fichiers statiques (HTML, CSS)
    let urlPath = req.url === '/' ? '/index.html' : req.url;
    let filePath = path.join(__dirname, 'public', urlPath);

    if (!filePath.startsWith(path.join(__dirname, 'public'))) {
        res.writeHead(403);
        res.end('Interdit');
        return;
    }

    const extname = path.extname(filePath);
    let contentType = 'text/html';
    if (extname === '.css') contentType = 'text/css';

    fs.readFile(filePath, (err, content) => {
        if (err) {
            res.writeHead(404, { 'Content-Type': 'text/html' });
            res.end('<h1>404 Introuvable</h1>');
        } else {
            res.writeHead(200, { 'Content-Type': contentType + '; charset=utf-8' });
            res.end(content, 'utf-8');
        }
    });
});

server.listen(PORT, () => {
    console.log(`Démarré sur : http://localhost:${PORT}`);
});