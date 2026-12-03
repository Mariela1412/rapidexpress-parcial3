require('dotenv').config();
const express = require('express');
const path = require('path');
const { MongoClient, ObjectId } = require('mongodb');
const cfg = require('./config');

const app = express();
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

const PORT = process.env.PORT || 3000;
const MONGODB_URI = process.env.MONGODB_URI;
const DB_NAME = process.env.DB_NAME || 'db_rapidexpress';

if (!MONGODB_URI) {
  console.error('Falta MONGODB_URI en el archivo .env');
  process.exit(1);
}

const client = new MongoClient(MONGODB_URI);
let db;
const col = (nombre) => db.collection(cfg.colecciones[nombre]);


const esId = (v) => typeof v === 'string' && /^[0-9a-fA-F]{24}$/.test(v);


function convertirIds(obj) {
  if (Array.isArray(obj)) return obj.map(convertirIds);
  if (obj && typeof obj === 'object' && !(obj instanceof ObjectId) && !(obj instanceof Date)) {
    const r = {};
    for (const [k, v] of Object.entries(obj)) {
      r[k] = (k === '_id' || k.startsWith('id_')) && esId(v) ? new ObjectId(v) : convertirIds(v);
    }
    return r;
  }
  return obj;
}


function convertirFechas(obj) {
  if (Array.isArray(obj)) return obj.map(convertirFechas);
  if (obj && typeof obj === 'object' && !(obj instanceof ObjectId) && !(obj instanceof Date)) {
    const r = {};
    for (const [k, v] of Object.entries(obj)) {
      r[k] = typeof v === 'string' && /^\d{4}-\d{2}-\d{2}T/.test(v) ? new Date(v) : convertirFechas(v);
    }
    return r;
  }
  return obj;
}

const num = (v) => (v === undefined || v === '' ? undefined : Number(v));
const wrap = (fn) => (req, res) =>
  Promise.resolve(fn(req, res)).catch((e) => {
    console.error(e);
    res.status(500).json({ error: e.message });
  });


function crud(ruta, nombreCol) {
  const r = express.Router();

  
  r.get('/', wrap(async (req, res) => {
    const limit = Math.min(Number(req.query.limit) || 100, 500);
    res.json(await col(nombreCol).find({}).limit(limit).toArray());
  }));

 
  r.get('/:id', wrap(async (req, res) => {
    if (!esId(req.params.id)) return res.status(400).json({ error: 'ID inválido' });
    const doc = await col(nombreCol).findOne({ _id: new ObjectId(req.params.id) });
    if (!doc) return res.status(404).json({ error: 'No encontrado' });
    res.json(doc);
  }));

  
  r.post('/', wrap(async (req, res) => {
    if (!req.body || !Object.keys(req.body).length)
      return res.status(400).json({ error: 'El cuerpo está vacío' });
    const doc = convertirFechas(convertirIds(req.body));
    delete doc._id;
    const r1 = await col(nombreCol).insertOne(doc);
    res.status(201).json({ _id: r1.insertedId, ...doc });
  }));

 
  r.put('/:id', wrap(async (req, res) => {
    if (!esId(req.params.id)) return res.status(400).json({ error: 'ID inválido' });
    const doc = convertirFechas(convertirIds(req.body || {}));
    delete doc._id;
    if (!Object.keys(doc).length) return res.status(400).json({ error: 'No hay campos para actualizar' });
    const r1 = await col(nombreCol).updateOne({ _id: new ObjectId(req.params.id) }, { $set: doc });
    if (!r1.matchedCount) return res.status(404).json({ error: 'No encontrado' });
    res.json({ mensaje: 'Actualizado', modificados: r1.modifiedCount });
  }));


  r.delete('/:id', wrap(async (req, res) => {
    if (!esId(req.params.id)) return res.status(400).json({ error: 'ID inválido' });
    const r1 = await col(nombreCol).deleteOne({ _id: new ObjectId(req.params.id) });
    if (!r1.deletedCount) return res.status(404).json({ error: 'No encontrado' });
    res.json({ mensaje: 'Eliminado' });
  }));

  app.use(ruta, r);
}

crud('/api/clientes', 'clientes');
crud('/api/repartidores', 'repartidores');
crud('/api/envios', 'envios');


const B = express.Router();


B.get('/envios', wrap(async (req, res) => {
  const E = cfg.envios;
  const { estado, departamento } = req.query;
  const filtro = { [E.estado]: { $in: E.estadosActivos } };
  if (estado && E.estadosActivos.includes(estado)) filtro[E.estado] = estado;
  if (departamento) filtro[E.departamento] = { $regex: `^${escapar(departamento)}$`, $options: 'i' };
  const min = num(req.query.costoMin), max = num(req.query.costoMax);
  if (min !== undefined || max !== undefined) {
    filtro[E.costo] = {};
    if (min !== undefined) filtro[E.costo].$gte = min;
    if (max !== undefined) filtro[E.costo].$lte = max;
  }
  res.json(await col('envios').find(filtro).sort({ [E.costo]: -1 }).limit(200).toArray());
}));


B.get('/repartidores-disponibles', wrap(async (req, res) => {
  const R = cfg.repartidores;
  const filtro = {};
  const disp = req.query.disponible === undefined ? 'true' : req.query.disponible;
  filtro[R.disponibilidad] = disp === 'true' ? R.valorDisponible : { $ne: R.valorDisponible };
  if (req.query.zona) filtro[R.zonaDepartamento] = { $regex: `^${escapar(req.query.zona)}$`, $options: 'i' };
  res.json(await col('repartidores').find(filtro).limit(200).toArray());
}));


B.get('/pagos-revision', wrap(async (req, res) => {
  const P = cfg.pagos;
  const filtro = { [P.estado]: { $in: P.estadosRevision } };
  if (req.query.estado) filtro[P.estado] = req.query.estado;
  if (req.query.metodo) filtro[P.metodo] = { $regex: `^${escapar(req.query.metodo)}$`, $options: 'i' };
  const min = num(req.query.montoMin), max = num(req.query.montoMax);
  if (min !== undefined || max !== undefined) {
    filtro[P.monto] = {};
    if (min !== undefined) filtro[P.monto].$gte = min;
    if (max !== undefined) filtro[P.monto].$lte = max;
  }
  res.json(await col('pagos').find(filtro).sort({ [P.monto]: -1 }).limit(200).toArray());
}));


B.get('/clientes-top', wrap(async (req, res) => {
  const E = cfg.envios;
  const minEnvios = num(req.query.minEnvios) || 1;
  const limite = Math.min(num(req.query.limite) || 10, 100);
  const datos = await col('envios').aggregate([
    { $group: { _id: `$${E.idCliente}`, totalEnvios: { $sum: 1 }, costoAcumulado: { $sum: `$${E.costo}` } } },
    { $match: { totalEnvios: { $gte: minEnvios } } },
    { $sort: { totalEnvios: -1, costoAcumulado: -1 } },
    { $limit: limite },
    { $lookup: { from: cfg.colecciones.clientes, localField: '_id', foreignField: '_id', as: 'cliente' } },
    { $unwind: { path: '$cliente', preserveNullAndEmptyArrays: true } },
    { $project: { _id: 1, cliente: 1, totalEnvios: 1, costoAcumulado: { $round: ['$costoAcumulado', 2] } } },
  ]).toArray();
  res.json(datos);
}));


B.get('/repartidores-top', wrap(async (req, res) => {
  const E = cfg.envios;
  const minEntregas = num(req.query.minEntregas) || 1;
  const limite = Math.min(num(req.query.limite) || 10, 100);
  const datos = await col('envios').aggregate([
    { $match: { [E.estado]: E.estadoEntregado } },
    { $group: { _id: `$${E.idRepartidor}`, entregas: { $sum: 1 } } },
    { $match: { entregas: { $gte: minEntregas } } },
    { $sort: { entregas: -1 } },
    { $limit: limite },
    { $lookup: { from: cfg.colecciones.repartidores, localField: '_id', foreignField: '_id', as: 'repartidor' } },
    { $unwind: { path: '$repartidor', preserveNullAndEmptyArrays: true } },
  ]).toArray();
  res.json(datos);
}));

app.use('/api/busquedas', B);


app.get('/api/esquema', wrap(async (req, res) => {
  const out = {};
  for (const n of Object.keys(cfg.colecciones)) out[n] = await col(n).findOne({});
  res.json(out);
}));

function escapar(s) {
  return String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}


client.connect()
  .then(() => {
    db = client.db(DB_NAME);
    console.log('Conectado a MongoDB Atlas');
    app.listen(PORT, () => console.log(`Servidor ejecutándose en puerto ${PORT}`));
  })
  .catch((e) => {
    console.error('Error de conexión:', e.message);
    process.exit(1);
  });
