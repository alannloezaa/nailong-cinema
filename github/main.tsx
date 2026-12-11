/// <reference types="vite/client" />
import React from 'react';
import {createRoot} from 'react-dom/client';
import Cinema from '../app/cinema-client';
import '../app/globals.css';
const apiOrigin = import.meta.env.VITE_NAILONG_API_ORIGIN;
if (apiOrigin) Object.assign(window, {NAILONG_API: new URL(apiOrigin).origin});
createRoot(document.getElementById('root')!).render(<Cinema deploymentPending={!apiOrigin}/>);
