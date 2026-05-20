const http = require('http');
const fs = require('fs');
const path = require('path');

const PORT = 3000;
const DATA_FILE = path.join(__dirname, 'data.json');

// --- 1. CRÉATION DES DOSSIERS POUR LES TICKETS ---
const dirs = ['tickets', 'tickets/ian', 'tickets/nael'];
dirs.forEach(dir => {
    const fullPath = path.join(__dirname, dir);
    if (!fs.existsSync(fullPath)) fs.mkdirSync(fullPath);
});

// --- 2. INITIALISATION DE LA BASE DE DONNÉES ---
if (!fs.existsSync(DATA_FILE)) {
    const initialData = {
        avions: [], trains: [], logements: [],
        notes: { ian: [], nael: [] }, // Ajout de la base de données Nael et Ian
        norvege: {
            autopass: false, ferrypay: false,
            checklist: {
                "Passeport ou CNI en cours de validité": false,
                "Carte bancaire avec option internationale": false,
                "Sous-vêtements thermiques en laine mérinos": false,
                "Veste imperméable et coupe-vent": false,
                "Chaussures de randonnée": false,
                "Application météo Yr.no": false
            }
        }
    };
    fs.writeFileSync(DATA_FILE, JSON.stringify(initialData, null, 2), 'utf8');
}

// =========================================================================
// ⚠️ CLÉ API OPENROUTER ICI ⚠️
// Remplacez "VOTRE_CLE_API_OPENROUTER_ICI" par votre vraie clé en gardant les guillemets
// =========================================================================
const OPENROUTER_API_KEY = process.env.OPENROUTER_API_KEY || "VOTRE_CLE_API_OPENROUTER_ICI";


// --- 3. DÉMARRAGE DU SERVEUR ---
const server = http.createServer(async (req, res) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS, DELETE');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

    if (req.method === 'OPTIONS') { res.writeHead(200); res.end(); return; }

    // API: LIRE LES DONNÉES
    if (req.url === '/api/data' && req.method === 'GET') {
        fs.readFile(DATA_FILE, 'utf8', (err, data) => {
            if (err) { res.writeHead(500); res.end('Erreur'); return; }
            res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
            res.end(data);
        }); return;
    }

    // API: SAUVEGARDER LES DONNÉES (Tableau de bord, Logements, Transports)
    if (req.url === '/api/data' && req.method === 'POST') {
        let body = '';
        req.on('data', chunk => { body += chunk.toString(); });
        req.on('end', () => {
            try {
                fs.writeFile(DATA_FILE, JSON.stringify(JSON.parse(body), null, 2), 'utf8', () => {
                    res.writeHead(200, { 'Content-Type': 'application/json' });
                    res.end(JSON.stringify({ success: true }));
                });
            } catch (e) { res.writeHead(400); res.end(); }
        }); return;
    }

    // API: ANALYSE IA (OCR VIA OPENROUTER)
    if (req.url === '/api/analyze-receipt' && req.method === 'POST') {
        let body = '';
        req.on('data', chunk => { body += chunk.toString(); });
        req.on('end', async () => {
            try {
                const parsedBody = JSON.parse(body);
                const imageBase64 = parsedBody.imageBase64;
                
                if (OPENROUTER_API_KEY === 'VOTRE_CLE_API_OPENROUTER_ICI') {
                    res.writeHead(400, { 'Content-Type': 'application/json' });
                    return res.end(JSON.stringify({ error: "Veuillez configurer votre clé API OpenRouter à la ligne 36 de server.js" }));
                }

                const response = await fetch("https://openrouter.ai/api/v1/chat/completions", {
                    method: "POST",
                    headers: {
                        "Authorization": "Bearer " + OPENROUTER_API_KEY,
                        "Content-Type": "application/json"
                    },
                    body: JSON.stringify({
                        model: "mistralai/pixtral-12b",
                        messages: [{
                            role: "user",
                            content: [
                                { type: "text", text: "Extrais les informations de ce ticket. Renvoie UNIQUEMENT un JSON avec : 'montant' (nombre), 'devise' (ex: NOK), 'tva' (nombre), 'commerce' (texte), 'date' (YYYY-MM-DD), 'heure' (HH:MM)." },
                                { type: "image_url", image_url: { url: imageBase64 } }
                            ]
                        }]
                    })
                });

                const aiData = await response.json();
                let textContent = aiData.choices[0].message.content;
                textContent = textContent.replace(/```json/g, '').replace(/```/g, '').trim();
                const parsedJSON = JSON.parse(textContent);

                res.writeHead(200, { 'Content-Type': 'application/json' });
                res.end(JSON.stringify(parsedJSON));
            } catch (e) {
                console.error("Erreur IA:", e);
                res.writeHead(500, { 'Content-Type': 'application/json' });
                res.end(JSON.stringify({ error: 'Erreur lors de l\\'analyse du ticket' }));
            }
        });
        return;
    }

    // API: UPLOAD ET SAUVEGARDE NOTE DE FRAIS
    if (req.url === '/api/save-note' && req.method === 'POST') {
        let body = '';
        req.on('data', chunk => { body += chunk.toString(); });
        req.on('end', () => {
            try {
                const parsedBody = JSON.parse(body);
                const user = parsedBody.user;
                const imageBase64 = parsedBody.imageBase64;
                
                const filename = "ticket_" + Date.now() + ".jpg";
                const filepath = path.join(__dirname, 'tickets', user, filename);
                const base64Data = imageBase64.replace(/^data:image\\/\\w+;base64,/, "");
                fs.writeFileSync(filepath, base64Data, 'base64');
                
                const currentData = JSON.parse(fs.readFileSync(DATA_FILE, 'utf8'));
                if (!currentData.notes) currentData.notes = { ian: [], nael: [] };
                
                currentData.notes[user].push({
                    image: "/tickets/" + user + "/" + filename,
                    montant: parsedBody.montant, 
                    devise: parsedBody.devise, 
                    tva: parsedBody.tva, 
                    commerce: parsedBody.commerce, 
                    date: parsedBody.date, 
                    heure: parsedBody.heure,
                    timestamp: Date.now()
                });
                
                fs.writeFileSync(DATA_FILE, JSON.stringify(currentData, null, 2), 'utf8');
                
                res.writeHead(200, { 'Content-Type': 'application/json' });
                res.end(JSON.stringify({ success: true }));
            } catch (e) {
                res.writeHead(500).end(JSON.stringify({ error: 'Erreur sauvegarde' }));
            }
        });
        return;
    }

    // API: SUPPRESSION DE NOTE DE FRAIS
    if (req.url === '/api/delete-note' && req.method === 'POST') {
        let body = '';
        req.on('data', chunk => { body += chunk.toString(); });
        req.on('end', () => {
            try {
                const parsedBody = JSON.parse(body);
                const user = parsedBody.user;
                const timestamp = parsedBody.timestamp;
                const currentData = JSON.parse(fs.readFileSync(DATA_FILE, 'utf8'));
                
                const notes = currentData.notes[user] || [];
                const noteIndex = notes.findIndex(n => n.timestamp === timestamp);
                
                if (noteIndex > -1) {
                    const note = notes[noteIndex];
                    const imagePath = path.join(__dirname, note.image);
                    if (fs.existsSync(imagePath)) {
                        fs.unlinkSync(imagePath);
                    }
                    
                    notes.splice(noteIndex, 1);
                    fs.writeFileSync(DATA_FILE, JSON.stringify(currentData, null, 2), 'utf8');
                }
                
                res.writeHead(200, { 'Content-Type': 'application/json' });
                res.end(JSON.stringify({ success: true }));
            } catch (e) {
                res.writeHead(500).end(JSON.stringify({ error: 'Erreur lors de la suppression' }));
            }
        });
        return;
    }

    // ROUTEUR DE FICHIERS STATIQUES (HTML, CSS, IMAGES)
    let urlPath = req.url === '/' ? '/index.html' : req.url;
    let filePath;
    
    if (urlPath.startsWith('/tickets/')) {
        filePath = path.join(__dirname, urlPath);
    } else {
        filePath = path.join(__dirname, 'public', urlPath);
    }

    const extname = path.extname(filePath);
    let contentType = 'text/html'; 
    if (extname === '.css') contentType = 'text/css';
    if (extname === '.jpg' || extname === '.jpeg') contentType = 'image/jpeg';
    if (extname === '.png') contentType = 'image/png';

    fs.readFile(filePath, (err, content) => {
        if (err) { res.writeHead(404); res.end('Introuvable'); } 
        else { res.writeHead(200, { 'Content-Type': contentType }); res.end(content); }
    });
});

server.listen(PORT, () => { console.log("Serveur démarré sur : http://localhost:" + PORT); });