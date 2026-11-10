import type { FastifyInstance } from 'fastify';
import { authenticate,requireSuperAdmin } from '../middleware/auth.middleware.js';
import { superAdminController as c } from '../controllers/super-admin.controller.js';
export async function superAdminRoutes(app:FastifyInstance){
 app.addHook('preHandler',authenticate);app.addHook('preHandler',requireSuperAdmin);
 app.get('/overview',c.overview);app.get('/analytics',c.analytics);
 app.get('/transactions',c.transactions);app.post('/transactions',c.createTransaction);
 app.get('/organizations',c.organizations);app.post('/organizations',c.createOrganization);app.patch('/organizations/:id',c.updateOrganization);
 app.get('/users',c.users);app.patch('/users/:id',c.updateUser);app.put('/users/:id/ownership',c.assignOwnership);
 app.get('/services',c.services);app.post('/services',c.createService);app.patch('/services/:id',c.updateService);
 app.get('/audit',c.audit);app.get('/settings',c.settings);app.put('/settings',c.saveSettings);
 app.get('/notifications',c.notifications);app.patch('/notifications/:id/read',c.markNotification);
 app.get('/gateway',c.gateway);app.put('/gateway',c.saveGateway);
 app.get('/backups',c.backups);app.post('/backups',c.createBackup);app.get('/backups/:id/download',c.downloadBackup);
 app.get('/assistant',c.assistantHistory);app.post('/assistant',c.assistantReply);
}
