process.on('uncaughtException', (err) => {
    console.error('🔥 ERRO CRÍTICO QUE MATOU O SERVIDOR:', err);
});

process.on('unhandledRejection', (reason) => {
    console.error('🔥 PROMESSA REJEITADA:', reason);
});

const express = require('express');
const sqlite3 = require('sqlite3').verbose();
const path = require('path');
const basicAuth = require('express-basic-auth');

const app = express();
const PORT = process.env.PORT || 3001; // <-- Dinâmico para o Render funcionar

// Middleware para aceitar JSON e requisições maiores (imagens em Base64)
app.use(express.json({ limit: '10mb' }));

// Servir arquivos estáticos diretamente da raiz do projeto (onde está o index.html, imagens, etc.)
app.use(express.static(__dirname));

// --- CONFIGURAÇÃO DE SEGURANÇA ---
const authMiddleware = basicAuth({
    users: { 'mari': 'doces123' },
    challenge: true,
    realm: 'Painel da Mari'
});

// Configuração e Conexão com o Banco de Dados SQLite
const dbFile = path.join(__dirname, 'confeitaria.db');
const db = new sqlite3.Database(dbFile, (err) => {
    if (err) {
        console.error('Erro ao conectar ao banco de dados:', err.message);
    } else {
        console.log('Conectado ao banco de dados SQLite com sucesso.');
    }
});

// Criação automática das tabelas se elas não existirem
db.serialize(() => {
    db.run(`CREATE TABLE IF NOT EXISTS produtos (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        nome TEXT NOT NULL,
        categoria TEXT NOT NULL,
        preco REAL NOT NULL,
        descricao TEXT,
        status TEXT DEFAULT 'Ativo',
        imagem TEXT,
        opcionais TEXT
    )`);

    db.run(`CREATE TABLE IF NOT EXISTS encomendas (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        cliente_nome TEXT NOT NULL,
        cliente_whatsapp TEXT NOT NULL,
        data_evento TEXT NOT NULL,
        tipo_entrega TEXT NOT NULL,
        itens TEXT NOT NULL,
        valor_total REAL NOT NULL,
        status TEXT DEFAULT 'Aguardando Pagamento'
    )`);
});

// --- ROTA PRINCIPAL (ABRE O SITE DA LOJA) ---
app.get('/', (req, res) => {
    res.sendFile(path.join(__dirname, 'index.html'));
});

// --- ROTA PARA O PAINEL ADMINISTRATIVO (PROTEGIDA) ---
app.get('/admin', authMiddleware, (req, res) => {
    res.sendFile(path.join(__dirname, 'admin.html'));
});

// --- ROTAS DA API: PRODUTOS ---

// 1. Listar todos os produtos (PÚBLICO - Para a loja ler o cardápio)
app.get('/api/produtos', (req, res) => {
    db.all(`SELECT * FROM produtos`, [], (err, rows) => {
        if (err) {
            return res.status(500).json({ error: err.message });
        }
        res.json(rows);
    });
});

// 2. Cadastrar novo produto (PROTEGIDA)
app.post('/api/produtos', authMiddleware, (req, res) => {
    const { nome, categoria, preco, descricao, status, imagem, opcionais } = req.body;
    const query = `INSERT INTO produtos (nome, categoria, preco, descricao, status, imagem, opcionais) VALUES (?, ?, ?, ?, ?, ?, ?)`;
    const params = [nome, categoria, preco, descricao, status || 'Ativo', imagem, opcionais];

    db.run(query, params, function(err) {
        if (err) {
            return res.status(500).json({ error: err.message });
        }
        res.json({ id: this.lastID });
    });
});

// 3. Atualizar produto existente (PROTEGIDA)
app.put('/api/produtos/:id', authMiddleware, (req, res) => {
    const { id } = req.params;
    const { nome, categoria, preco, descricao, status, imagem, opcionais } = req.body;
    const query = `UPDATE produtos SET nome = ?, categoria = ?, preco = ?, descricao = ?, status = ?, imagem = ?, opcionais = ? WHERE id = ?`;
    const params = [nome, categoria, preco, descricao, status, imagem, opcionais, id];

    db.run(query, params, function(err) {
        if (err) {
            return res.status(500).json({ error: err.message });
        }
        res.json({ updated: this.changes });
    });
});

// 4. Excluir produto (PROTEGIDA)
app.delete('/api/produtos/:id', authMiddleware, (req, res) => {
    const { id } = req.params;
    db.run(`DELETE FROM produtos WHERE id = ?`, id, function(err) {
        if (err) {
            return res.status(500).json({ error: err.message });
        }
        res.json({ deleted: this.changes });
    });
});

// --- ROTAS DA API: ENCOMENDAS ---

// 1. Listar encomendas (PROTEGIDA)
app.get('/api/encomendas', authMiddleware, (req, res) => {
    db.all(`SELECT * FROM encomendas`, [], (err, rows) => {
        if (err) {
            return res.status(500).json({ error: err.message });
        }
        res.json(rows);
    });
});

// 2. Criar nova encomenda (PROTEGIDA)
app.post('/api/encomendas', authMiddleware, (req, res) => {
    const { cliente_nome, cliente_whatsapp, data_evento, tipo_entrega, itens, valor_total } = req.body;
    const query = `INSERT INTO encomendas (cliente_nome, cliente_whatsapp, data_evento, tipo_entrega, itens, valor_total, status) VALUES (?, ?, ?, ?, ?, ?, 'Aguardando Pagamento')`;
    const params = [cliente_nome, cliente_whatsapp, data_evento, tipo_entrega, itens, valor_total];

    db.run(query, params, function(err) {
        if (err) {
            return res.status(500).json({ error: err.message });
        }
        res.json({ id: this.lastID });
    });
});

// Inicializar o servidor
const server = app.listen(PORT, () => {
    console.log(`Loja da Confeitaria rodando na porta ${PORT}`);
});

server.on('error', (err) => {
    console.error('❌ ERRO CRÍTICO NO SERVIDOR HTTP:', err);
});