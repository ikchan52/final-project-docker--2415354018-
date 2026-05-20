const express = require('express');
const mysql = require('mysql2');
const redis = require('redis');
require('dotenv').config();

const app = express();
app.use(express.json());


const connection = mysql.createPool({
    host: process.env.DB_HOST,
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME,
});


const initDatabase = () => {
    connection.query('SELECT 1', (err) => {
        if (err) {
            console.log('Database belum ready, retry 3 detik lagi...', err.message);
            setTimeout(initDatabase, 3000);
            return;
        }
        console.log('Database connected');

        connection.query(`CREATE TABLE IF NOT EXISTS users (
            id INT AUTO_INCREMENT PRIMARY KEY,
            name VARCHAR(100) NOT NULL
        )`);
    });
};


const redisClient = redis.createClient({
    url: `redis://${process.env.REDIS_HOST || 'redis'}:6379`
});
redisClient.on('error', err => console.log('Redis Client Error', err));

async function connectRedis() {
    try {
        await redisClient.connect();
        console.log('Berhasil terhubung ke Redis');
    } catch (err) {
        console.log('Gagal terhubung ke Redis:', err.message);
    }
}

connectRedis();
initDatabase();



app.get('/', (req, res) => {
    res.send('Backend User Service Running');
});


app.get('/users', (req, res) => {
    connection.query('SELECT id, name FROM users', (err, results) => {
        if (err) return res.status(500).json({ error: err.message });
        res.json(results);
    });
});


app.post('/users', (req, res) => {
    const { name } = req.body;
    if (!name) return res.status(400).json({ error: "Name is required" });

    connection.query('INSERT INTO users (name) VALUES (?)', [name], (err, results) => {
        if (err) return res.status(500).json({ error: err.message });
        res.status(201).json({ id: results.insertId, name });
    });
});


app.put('/users/:id', (req, res) => {
    const { id } = req.params;
    const { name } = req.body;

    connection.query('UPDATE users SET name = ? WHERE id = ?', [name, id], (err, results) => {
        if (err) return res.status(500).json({ error: err.message });
        if (results.affectedRows === 0) return res.status(404).json({ message: "User not found" });
        res.json({ id, name });
    });
});


app.delete('/users/:id', (req, res) => {
    const { id } = req.params;

    connection.query('DELETE FROM users WHERE id = ?', [id], (err, results) => {
        if (err) return res.status(500).json({ error: err.message });
        if (results.affectedRows === 0) return res.status(404).json({ message: "User not found" });
        res.json({ message: `User with ID ${id} deleted successfully` });
    });
});


const PORT = process.env.APP_PORT || 3000;
app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server running on port ${PORT}`);
});