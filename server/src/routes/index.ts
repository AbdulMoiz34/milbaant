import { Router } from 'express';
import * as admin from '../controllers/admin';
import * as auth from '../controllers/auth';
import * as deliveries from '../controllers/deliveries';
import * as donations from '../controllers/donations';
import * as organisations from '../controllers/organisations';
import * as requests from '../controllers/requests';
import * as support from '../controllers/support';
import { authorize, requireSignIn } from '../middleware/auth';
import { aiLimit, geocodeLimit, registerLimit, signInLimit, uploadLimit } from '../middleware/limits';
import { documentUpload, imageUpload } from '../middleware/upload';

export const api = Router();

/* ---------- Public */
api.get('/health', (_req, res) => {
  res.json({ ok: true });
});
api.get('/public/meta', support.publicMeta);
api.get('/public/impact', support.impact);

/* ---------- Accounts */
api.post('/auth/register', registerLimit, auth.register);
api.post('/auth/login', signInLimit, auth.login);
api.post('/auth/logout', auth.logout);
api.get('/auth/me', auth.me);
api.get('/auth/invites/:token', signInLimit, auth.readInvite);
api.post('/auth/invites/:token', registerLimit, auth.acceptInvite);
api.post('/auth/reset/:token', signInLimit, auth.resetPassword);

/* ---------- Everything below needs a signed-in account */
api.use(requireSignIn);
api.patch('/auth/me', auth.updateAccount);
api.patch('/auth/me/profile', auth.updateProfile);
api.patch('/auth/me/availability', authorize('tracking:share'), auth.updateAvailability);
api.post('/auth/change-password', signInLimit, auth.changePassword);

/* ---------- Donations */
api.post('/donations', authorize('donation:create'), donations.create);
api.get('/donations', authorize('donation:create', 'team:manage', 'donation:monitor'), donations.list);
api.get('/donations/:id', authorize('donation:create', 'team:manage', 'donation:monitor'), donations.get);
api.patch('/donations/:id', authorize('donation:edit-own'), donations.update);
api.post('/donations/:id/cancel', authorize('donation:edit-own', 'donation:override'), donations.cancel);
api.post('/donations/:id/accept', authorize('donation:review'), donations.accept);
api.post('/donations/:id/reject', authorize('donation:review'), donations.reject);
api.post('/donations/:id/release', authorize('donation:review'), donations.release);
api.post('/donations/:id/finish', authorize('allocation:manage'), donations.finish);
api.post('/donations/:id/questions', authorize('donation:review'), donations.ask);
api.post('/donations/:id/questions/:questionId/answer', authorize('donation:edit-own'), donations.answer);

/* ---------- Beneficiary requests */
api.post('/requests', authorize('request:create'), requests.create);
api.get('/requests', authorize('request:create', 'team:manage', 'donation:monitor'), requests.list);
api.get('/requests/:id', authorize('request:create', 'team:manage', 'donation:monitor'), requests.get);
api.patch('/requests/:id/status', authorize('request:create', 'request:review', 'donation:override'), requests.setStatus);

/* ---------- Matching and assignments */
api.post('/allocations', authorize('allocation:manage'), deliveries.allocate);
api.post('/allocations/:id/release', authorize('allocation:manage'), deliveries.releaseAllocation);
api.post('/assignments', authorize('assignment:manage'), deliveries.assign);
api.get('/assignments', deliveries.list);
api.get('/assignments/:id', deliveries.get);
api.patch('/assignments/:id/status', authorize('assignment:deliver', 'assignment:manage'), deliveries.setStatus);
api.post('/assignments/:id/notes', authorize('assignment:deliver'), deliveries.addNote);

/* ---------- Delivery */
api.post('/delivery/:id/location-consent', authorize('tracking:share'), deliveries.setConsent);
api.post('/delivery/:id/location', authorize('tracking:share'), deliveries.location);
api.get('/delivery/:id/path', authorize('tracking:view'), deliveries.path);
api.post('/delivery/:id/pickup-proof', authorize('assignment:deliver'), uploadLimit, imageUpload.array('photos', 5), deliveries.proof('pickup_proof'));
api.post('/delivery/:id/delivery-proof', authorize('assignment:deliver'), uploadLimit, imageUpload.array('photos', 5), deliveries.proof('delivery_proof'));
api.post('/delivery/:id/confirm', authorize('receipt:confirm', 'assignment:manage'), deliveries.confirm);

/* ---------- NGOs, volunteers, team */
api.get('/ngos', organisations.listNgos);
api.get('/ngos/:id', organisations.getNgo);
api.patch('/ngos/:id/verify', authorize('ngo:verify'), organisations.verifyNgo);
api.get('/ngos/:id/documents', authorize('ngo:verify'), organisations.ngoDocuments);
api.get('/volunteers', authorize('volunteer:verify'), organisations.listVolunteers);
api.get('/volunteers/:id', authorize('volunteer:verify'), organisations.getVolunteer);
api.get('/volunteers/:id/documents', authorize('volunteer:verify'), organisations.volunteerDocuments);
api.patch('/volunteers/:id/verify', authorize('volunteer:verify'), organisations.verifyVolunteer);
api.get('/team', authorize('team:manage'), auth.team);
api.post('/team/invites', authorize('team:manage'), auth.invite);
api.delete('/team/invites/:id', authorize('team:manage'), auth.cancelInvite);
api.delete('/team/members/:id', authorize('team:manage'), auth.removeMember);

/* ---------- Dashboards */
api.get('/dashboard/donor', authorize('donation:create'), organisations.donorDashboard);
api.get('/dashboard/ngo', authorize('team:manage'), organisations.ngoDashboard);
api.get('/dashboard/ngo/impact', authorize('team:manage'), organisations.ngoImpactReport);

/* ---------- Media */
api.post('/media/images', authorize('donation:create'), uploadLimit, imageUpload.array('photos', 10), support.uploadImages);
api.get('/media/images/:id', support.image);
api.delete('/media/images/:id', authorize('donation:create'), support.deleteImage);
api.get('/media/documents', support.myDocuments);
api.post('/media/documents', uploadLimit, documentUpload.single('file'), support.uploadDocument);
api.get('/media/documents/:id', support.document);
api.delete('/media/documents/:id', support.deleteDocument);

/* ---------- Address search */
api.get('/geo/search', geocodeLimit, support.geoSearch);
api.get('/geo/describe', geocodeLimit, support.geoDescribe);

/* ---------- Notifications, reports, reviews */
api.get('/notifications', support.listNotifications);
api.post('/notifications/read-all', support.readAllNotifications);
api.patch('/notifications/:id/read', support.readNotification);
api.post('/complaints', authorize('complaint:create'), support.createComplaint);
api.get('/complaints', support.listComplaints);
api.get('/complaints/:id', support.getComplaint);
api.patch('/complaints/:id', authorize('complaint:manage'), support.updateComplaint);
api.post('/reviews', support.createReview);

/* ---------- AI assistance. Suggestions only: none of these change any record. */
api.post('/ai/voice-to-donation', authorize('donation:create'), aiLimit, support.voiceToDonation);
api.post('/ai/donation-description', authorize('donation:create'), aiLimit, support.donationDescription);
api.post('/ai/matching-suggestions', authorize('donation:create', 'team:manage', 'donation:monitor'), aiLimit, support.matchingSuggestions);

/* ---------- Admin */
const adminApi = Router();
adminApi.get('/overview', authorize('report:view'), admin.overview);
adminApi.get('/insights', authorize('report:view'), aiLimit, admin.insights);
adminApi.get('/reports', authorize('report:view'), admin.reports);
adminApi.get('/reports/export/:kind', authorize('report:view'), admin.exportReport);
adminApi.get('/users', authorize('user:manage'), admin.users);
adminApi.get('/users/:id', authorize('user:manage'), admin.user);
adminApi.patch('/users/:id/status', authorize('user:manage'), admin.userStatus);
adminApi.patch('/users/:id/role', authorize('user:manage'), admin.userRole);
adminApi.post('/users/:id/reset-link', authorize('user:manage'), admin.resetLink);
adminApi.post('/requests/:id/contact', authorize('request:contact'), requests.contact);
adminApi.get('/audit-logs', authorize('audit:view'), admin.auditLogs);
adminApi.get('/system', authorize('settings:manage'), admin.system);
adminApi.get('/settings', authorize('settings:manage'), admin.settings);
adminApi.put('/settings', authorize('settings:manage'), admin.saveSettings);
adminApi.get('/categories', authorize('catalog:manage'), admin.categories);
adminApi.post('/categories', authorize('catalog:manage'), admin.createCategory);
adminApi.put('/categories/:id', authorize('catalog:manage'), admin.updateCategory);
adminApi.delete('/categories/:id', authorize('catalog:manage'), admin.deleteCategory);
adminApi.get('/service-areas', authorize('catalog:manage'), admin.areas);
adminApi.post('/service-areas', authorize('catalog:manage'), admin.createArea);
adminApi.put('/service-areas/:id', authorize('catalog:manage'), admin.updateArea);
adminApi.delete('/service-areas/:id', authorize('catalog:manage'), admin.deleteArea);
api.use('/admin', adminApi);
