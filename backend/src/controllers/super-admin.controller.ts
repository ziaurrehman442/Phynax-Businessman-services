import type { FastifyReply,FastifyRequest } from 'fastify';
import * as schema from '../schemas/super-admin.schema.js';import * as service from '../services/super-admin.service.js';
export const superAdminController={
 overview:async(_req:FastifyRequest,reply:FastifyReply)=>reply.send(await service.overview()),
 organizations:async(req:FastifyRequest,reply:FastifyReply)=>reply.send(await service.organizations(schema.listQuery.parse(req.query))),
 createOrganization:async(req:FastifyRequest,reply:FastifyReply)=>reply.code(201).send(await service.createOrganization(schema.createOrganizationSchema.parse(req.body),req)),
 updateOrganization:async(req:FastifyRequest,reply:FastifyReply)=>{const{id}=schema.idParams.parse(req.params);return reply.send(await service.updateOrganization(id,schema.updateOrganizationSchema.parse(req.body),req));},
 users:async(req:FastifyRequest,reply:FastifyReply)=>reply.send(await service.users(schema.listQuery.parse(req.query))),
 updateUser:async(req:FastifyRequest,reply:FastifyReply)=>{const{id}=schema.idParams.parse(req.params);return reply.send(await service.updateUser(id,schema.updateUserSchema.parse(req.body),req));},
 assignOwnership:async(req:FastifyRequest,reply:FastifyReply)=>{const{id}=schema.idParams.parse(req.params);return reply.send(await service.assignOwnership(id,schema.ownershipSchema.parse(req.body),req));},
 services:async(_req:FastifyRequest,reply:FastifyReply)=>reply.send(await service.services()),
 createService:async(req:FastifyRequest,reply:FastifyReply)=>reply.code(201).send(await service.createService(schema.serviceSchema.parse(req.body),req)),
 updateService:async(req:FastifyRequest,reply:FastifyReply)=>{const{id}=schema.idParams.parse(req.params);return reply.send(await service.updateService(id,schema.updateServiceSchema.parse(req.body),req));},
 audit:async(req:FastifyRequest,reply:FastifyReply)=>reply.send(await service.auditEvents(schema.listQuery.parse(req.query))),
 settings:async(_req:FastifyRequest,reply:FastifyReply)=>reply.send(await service.getSettings()),
 saveSettings:async(req:FastifyRequest,reply:FastifyReply)=>reply.send(await service.saveSettings(schema.settingsSchema.parse(req.body),req))
 ,analytics:async(_req:FastifyRequest,reply:FastifyReply)=>reply.send(await service.analytics())
 ,transactions:async(req:FastifyRequest,reply:FastifyReply)=>reply.send(await service.transactions(schema.listQuery.parse(req.query)))
 ,createTransaction:async(req:FastifyRequest,reply:FastifyReply)=>reply.code(201).send(await service.createTransaction(schema.transactionSchema.parse(req.body),req))
 ,notifications:async(req:FastifyRequest,reply:FastifyReply)=>reply.send(await service.notifications(req.auth.userId))
 ,markNotification:async(req:FastifyRequest,reply:FastifyReply)=>{const{id}=schema.idParams.parse(req.params);return reply.send(await service.markNotification(req.auth.userId,id));}
 ,gateway:async(_req:FastifyRequest,reply:FastifyReply)=>reply.send(await service.gateway())
 ,saveGateway:async(req:FastifyRequest,reply:FastifyReply)=>reply.send(await service.saveGateway(schema.gatewaySchema.parse(req.body),req))
 ,backups:async(_req:FastifyRequest,reply:FastifyReply)=>reply.send(await service.backups())
 ,createBackup:async(req:FastifyRequest,reply:FastifyReply)=>reply.code(201).send(await service.createBackup(req))
 ,downloadBackup:async(req:FastifyRequest,reply:FastifyReply)=>{const{id}=schema.idParams.parse(req.params);const backup=await service.downloadBackup(id);return reply.header('content-type','application/json').header('content-disposition',`attachment; filename="phynxa-backup-${id}.json"`).send(backup.snapshot);}
 ,assistantHistory:async(req:FastifyRequest,reply:FastifyReply)=>reply.send(await service.assistantHistory(req.auth.userId))
 ,assistantReply:async(req:FastifyRequest,reply:FastifyReply)=>reply.send(await service.assistantReply(req.auth.userId,schema.assistantSchema.parse(req.body).message))
};
