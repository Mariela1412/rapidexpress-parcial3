
module.exports = {
  colecciones: {
    clientes: 'clientes',
    repartidores: 'repartidores',
    envios: 'envios',
    pagos: 'pagos',
  },
  envios: {
    estado: 'estado',                 
    costo: 'costoEnvio',
    departamento: 'destino.departamento',
    idCliente: 'id_cliente',
    idRepartidor: 'id_repartidor',
    estadosActivos: ['pendiente', 'en ruta'],
    estadoEntregado: 'entregado',
  },
  repartidores: {
    disponibilidad: 'estado',         
    valorDisponible: 'activo',        
    zonaDepartamento: 'zonas.departamento',
  },
  pagos: {
    estado: 'estado',
    monto: 'monto',
    metodo: 'metodoPago',
    estadosRevision: ['pendiente', 'fallido'],
  },
};
