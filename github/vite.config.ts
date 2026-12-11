import {defineConfig} from 'vite';
import react from '@vitejs/plugin-react';
import {resolve} from 'node:path';
export default defineConfig({root:resolve('github'),base:'/nailong-cinema/',publicDir:resolve('public'),plugins:[react()],build:{outDir:resolve('pages-dist'),assetsDir:'',emptyOutDir:true}});
