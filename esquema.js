
require('dotenv').config();
const { MongoClient } = require('mongodb');
const cfg = require('./config');

const leer = (obj, ruta) => ruta.split('.').reduce((o, k) => (Array.isArray(o) ? o[0]?.[k] : o?.[k]), obj);

(async () => {
  const client = new MongoClient(process.env.MONGODB_URI);
  await client.connect();
  const db = client.db(process.env.DB_NAME || 'db_rapidexpress');
  const campos = {
    envios: [cfg.envios.estado, cfg.envios.costo, cfg.envios.departamento, cfg.envios.idCliente, cfg.envios.idRepartidor],
    repartidores: [cfg.repartidores.disponibilidad, cfg.repartidores.zonaDepartamento],
    pagos: [cfg.pagos.estado, cfg.pagos.monto, cfg.pagos.metodo],
    clientes: [],
  };
  for (const [n, nombre] of Object.entries(cfg.colecciones)) {
    const total = await db.collection(nombre).countDocuments();
    const doc = await db.collection(nombre).findOne({});
    console.log(`\n=== ${nombre} (${total} documentos) ===`);
    console.log(JSON.stringify(doc, null, 2));
    for (const c of campos[n] || []) {
      console.log(`  campo "${c}":`, leer(doc, c) === undefined ? 'NO EXISTE -> ajusta config.js' : 'OK');
    }
  }
  await client.close();
})().catch((e) => { console.error(e.message); process.exit(1); });
