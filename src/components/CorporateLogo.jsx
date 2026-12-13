// src/components/CorporateLogo.jsx
import React, { useState } from 'react';

// Lista de rutas automáticas por si Windows agrega doble extensión (.png.png)
const RUTAS_CANDIDATAS = [
  '/logo-igc.png',
  '/logo-igc.png.png',
  '/logo-igc.jpg',
  '/logo-igc.jpeg'
];

const CorporateLogo = ({ maxWidth = '180px', maxHeight = '56px', style = {} }) => {
  const [indiceRuta, setIndiceRuta] = useState(0);
  const [falloTotal, setFalloTotal] = useState(false);

  const manejarErrorCarga = () => {
    if (indiceRuta < RUTAS_CANDIDATAS.length - 1) {
      setIndiceRuta(indiceRuta + 1);
    } else {
      setFalloTotal(true);
    }
  };

  if (falloTotal) {
    return (
      <div style={{ display: 'inline-block', textAlign: 'left', ...style }}>
        <div style={{ fontSize: '24px', fontWeight: '900', color: '#111827', letterSpacing: '1px', lineHeight: '1' }}>
          IGC
        </div>
        <div style={{ fontSize: '15px', fontWeight: '600', color: '#1a5276', letterSpacing: '2.5px' }}>
          INTEGRA
        </div>
      </div>
    );
  }

  return (
    <img
      src={RUTAS_CANDIDATAS[indiceRuta]}
      alt="IGC Integra, C.A."
      onError={manejarErrorCarga}
      style={{
        maxWidth,
        maxHeight,
        objectFit: 'contain',
        display: 'block',
        ...style
      }}
    />
  );
};

export default CorporateLogo;