import Fastify from 'fastify';
import cookie from '@fastify/cookie'; import cors from '@fastify/cors'; import helmet from '@fastify/helmet'; import rateLimit from '@fastify/rate-limit';
import { config } from './config.js'; import { authRoutes } from './routes/auth.routes.js'; import { superAdminRoutes } from './routes/super-admin.routes.js'; import { registerErrorHandler } from './middleware/error.middleware.js';
export async function buildApp() {
  const app=Fastify({logger:{redact:['req.headers.authorization','req.headers.cookie','res.headers.set-cookie','body.password','body.credential','body.code']},trustProxy:config.NODE_ENV==='production',bodyLimit:32*1024});
  await app.register(helmet,{contentSecurityPolicy:false}); await app.register(cors,{origin:config.APP_ORIGIN,credentials:true,methods:['GET','POST','PUT','PATCH']}); await app.register(cookie); await app.register(rateLimit,{max:100,timeWindow:'1 minute'});
  app.get('/health',()=>({status:'ok',service:'phynxa-api'})); await app.register(authRoutes,{prefix:'/api/auth'}); await app.register(superAdminRoutes,{prefix:'/api/super-admin'});
  registerErrorHandler(app);
  return app;
}
