import 'fastify';
declare module 'fastify' { interface FastifyRequest { auth:{userId:number;role:'super_admin'|'admin'|'agent'|'user';organizationId:number|null;tokenVersion:number} } }
