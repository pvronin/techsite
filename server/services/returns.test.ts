import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { initializeSchema } from '../db/sqlite';
import { seedInitialData } from '../db/seed';
import { SqliteUserRepository } from '../repositories/user.repository';
import { SqliteProductRepository } from '../repositories/product.repository';
import { SqliteReviewRepository } from '../repositories/review.repository';

test('SqliteReviewRepository.listPaginatedByProduct filters by star band, sorts, and paginates deterministically', () => {
  const db = new DatabaseSync(':memory:');
  db.exec('PRAGMA foreign_keys = ON;');
  initializeSchema(db);
  seedInitialData(db, { includeDemoData: true });

  const userRepo = new SqliteUserRepository(db);
  const productRepo = new SqliteProductRepository(db);
  const reviewRepo = new SqliteReviewRepository(db);

  const product = productRepo.listAll(false)[0];
  assert.ok(product);

  for (let i = 1; i <= 7; i += 1) {
    const u = userRepo.create({
      username: `revuser${i}`,
      email: `revuser${i}@example.com`,
      fullName: `Reviewer ${i}`,
      passwordHash: 'salt:hash',
      role: 'customer',
    });
    const rev = reviewRepo.create({
      productId: product.id,
      userId: u.id,
      rating: (i % 5) + 1,
      title: `Review ${i}`,
      comment: `Detailed review text number ${i} for testing pagination`,
      pros: ['Good'],
      cons: [],
      moderationStatus: 'approved',
    });
    assert.ok(rev);
  }

  const page1 = reviewRepo.listPaginatedByProduct(product.id, {
    page: 1,
    pageSize: 5,
    sort: 'rating_desc',
    includeHidden: false,
  });
  assert.equal(page1.page, 1);
  assert.equal(page1.pageSize, 5);
  assert.equal(page1.items.length, 5);
  assert.ok(page1.total >= 7);
  assert.ok(page1.items[0].rating >= page1.items[4].rating);

  const page2 = reviewRepo.listPaginatedByProduct(product.id, {
    page: 2,
    pageSize: 5,
    sort: 'rating_desc',
    includeHidden: false,
  });
  assert.equal(page2.page, 2);
  assert.ok(page2.items.length >= 2);

  const only5Stars = reviewRepo.listPaginatedByProduct(product.id, {
    page: 1,
    pageSize: 10,
    rating: 5,
    includeHidden: false,
  });
  assert.ok(only5Stars.items.length >= 1);
  assert.ok(only5Stars.items.every((r) => Math.floor(r.rating) === 5));
});

test('Returns & Warranty service enforces ownership, delivered status, quantity bounds, staff updates, timeline history, and transactional restock', async () => {
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'avatech-returns-test-'));
  const tempDbPath = path.join(tempDir, 'store.sqlite');
  const prevDbPath = process.env.SQLITE_DB_PATH;
  process.env.SQLITE_DB_PATH = tempDbPath;

  try {
    const { getServerContext } = await import('../db/bootstrap');
    const {
      createCustomerReturnRequest,
      listCustomerReturnRequests,
      cancelCustomerReturnRequest,
      listStaffReturns,
      updateStaffReturnRequest,
    } = await import('./returns-service');

    const { userRepo, productRepo, orderRepo, auditRepo } = getServerContext();
    const customer = userRepo.create({
      username: 'ret_cust',
      email: 'ret_cust@example.com',
      fullName: 'مشتری تست مرجوعی',
      passwordHash: 'salt:hash',
      role: 'customer',
    });
    const otherUser = userRepo.create({
      username: 'other_cust',
      email: 'other_cust@example.com',
      fullName: 'کاربر دیگر',
      passwordHash: 'salt:hash',
      role: 'customer',
    });
    const staffAdmin = userRepo.create({
      username: 'ret_admin',
      email: 'ret_admin@example.com',
      fullName: 'مدیر مرجوعی',
      passwordHash: 'salt:hash',
      role: 'admin',
    });

    const product = productRepo.listAll(false)[0];
    assert.ok(product);
    const initialStock = product.stock;

    const order = orderRepo.createOrder({
      orderNumber: 'AVA-TEST-RMA-1',
      userId: customer.id,
      customerName: customer.fullName,
      customerPhone: '09121112233',
      shippingCity: 'تهران',
      shippingAddress: 'خیابان ولیعصر پلاک ۱۰',
      postalCode: '1234567890',
      paymentMethod: 'online',
      deliveryMethod: 'delivery',
      couponCode: null,
      discountAmount: 0,
      shippingCost: 0,
      totalAmount: product.price * 2,
      notes: null,
      items: [
        {
          productId: product.id,
          productTitle: product.title,
          productSku: product.sku,
          unitPrice: product.price,
          quantity: 2,
        },
      ],
    });
    const orderItem = order.items[0];
    assert.ok(orderItem);

    // Non-delivered order blocked
    const pendingRes = createCustomerReturnRequest({
      user: customer,
      body: {
        orderId: order.id,
        orderItemId: orderItem.id,
        quantity: 1,
        requestType: 'return',
        reasonCategory: 'defective',
        preferredResolution: 'refund',
        issueDescription: 'صفحه نمایش هنگام روشن شدن تصویر ندارد.',
      },
    });
    assert.equal(pendingRes.status, 400);

    // Mark order delivered
    orderRepo.updateStatus(order.id, 'delivered');

    // Non-owner blocked
    const otherRes = createCustomerReturnRequest({
      user: otherUser,
      body: {
        orderId: order.id,
        orderItemId: orderItem.id,
        quantity: 1,
        requestType: 'return',
        reasonCategory: 'defective',
        preferredResolution: 'refund',
        issueDescription: 'درخواست غیرمجاز کاربر دیگر برای تست.',
      },
    });
    assert.equal(otherRes.status, 404);

    // Customer creates first claim for qty 1
    const firstClaim = createCustomerReturnRequest({
      user: customer,
      body: {
        orderId: order.id,
        orderItemId: orderItem.id,
        quantity: 1,
        requestType: 'warranty',
        reasonCategory: 'warranty_claim',
        preferredResolution: 'repair',
        serialNumber: 'SN-AVATECH-9988',
        issueDescription: 'پورت تاندربولت سمت چپ پس از سه روز کارکرد قطع و وصل می‌شود.',
      },
    });
    assert.equal(firstClaim.status, 201);
    assert.ok(firstClaim.body.request);
    assert.equal(firstClaim.body.request.status, 'submitted');
    assert.equal(firstClaim.body.request.warrantyStatus, 'eligible');
    assert.equal(firstClaim.body.request.timeline.length, 1);

    // Over-quantity claim (asking for 2 when 1 already claimed out of 2) blocked
    const overQty = createCustomerReturnRequest({
      user: customer,
      body: {
        orderId: order.id,
        orderItemId: orderItem.id,
        quantity: 2,
        requestType: 'return',
        reasonCategory: 'defective',
        preferredResolution: 'refund',
        issueDescription: 'تلاش برای ثبت بیش از تعداد باقیمانده کالا.',
      },
    });
    assert.equal(overQty.status, 409);

    // Customer can cancel submitted request, freeing qty
    const cancelOk = cancelCustomerReturnRequest({
      user: customer,
      requestId: firstClaim.body.request.id,
    });
    assert.equal(cancelOk.status, 200);
    assert.equal(cancelOk.body.request?.status, 'cancelled');
    assert.equal(cancelOk.body.request?.timeline.length, 2);

    // Now customer can re-file for qty 1
    const secondClaim = createCustomerReturnRequest({
      user: customer,
      body: {
        orderId: order.id,
        orderItemId: orderItem.id,
        quantity: 1,
        requestType: 'return',
        reasonCategory: 'defective',
        preferredResolution: 'refund',
        issueDescription: 'آداپتور همراه کالا روشن نمی‌شود و دستگاه شارژ نمی‌شود.',
      },
    });
    assert.equal(secondClaim.status, 201);
    const activeId = secondClaim.body.request!.id;

    // Direct jump submitted -> refunded is rejected by the transition state machine (409)
    const directRefundJump = await updateStaffReturnRequest({
      actor: staffAdmin,
      requestId: activeId,
      body: {
        status: 'refunded',
        warrantyStatus: 'covered',
        refundAmount: product.price,
      },
    });
    assert.equal(directRefundJump.status, 409);

    // Staff transitions to under_review + inspecting
    const reviewStep = await updateStaffReturnRequest({
      actor: staffAdmin,
      requestId: activeId,
      body: {
        status: 'under_review',
        warrantyStatus: 'inspecting',
        inspectionNotes: 'پرونده تحویل واحد فنی شد.',
      },
    });
    assert.equal(reviewStep.status, 200);
    assert.equal(reviewStep.body.request?.timeline.length, 2);

    // Staff validates refundAmount bounds when moving under_review -> refunded
    const badRefund = await updateStaffReturnRequest({
      actor: staffAdmin,
      requestId: activeId,
      body: {
        status: 'refunded',
        warrantyStatus: 'covered',
        refundAmount: product.price * 5,
      },
    });
    assert.equal(badRefund.status, 400);

    // Customer cannot cancel after under_review
    const cancelLate = cancelCustomerReturnRequest({
      user: customer,
      requestId: activeId,
    });
    assert.equal(cancelLate.status, 409);

    // Invalid backward transition (under_review -> submitted) rejected with 409
    const invalidBack = await updateStaffReturnRequest({
      actor: staffAdmin,
      requestId: activeId,
      body: {
        status: 'submitted',
        warrantyStatus: 'eligible',
      },
    });
    assert.equal(invalidBack.status, 409);

    // Staff approves refund & restock
    const refundedRes = await updateStaffReturnRequest({
      actor: staffAdmin,
      requestId: activeId,
      body: {
        status: 'refunded',
        warrantyStatus: 'covered',
        refundAmount: product.price,
        inspectionNotes: 'نقص تایید شد؛ وجه مسترد و کالای تعمیری به انبار برگشت.',
        restock: true,
      },
    });
    assert.equal(refundedRes.status, 200);
    assert.equal(refundedRes.body.request?.timeline.length, 3);
    assert.equal(refundedRes.body.request?.isRestocked, true);
    assert.equal(refundedRes.body.request?.refundStatus, 'completed');
    assert.ok(refundedRes.body.request?.refundReference?.startsWith('RFD-'));
    assert.equal(productRepo.findById(product.id)?.stock, initialStock + 1);

    // Terminal status cannot revert back to under_review (409)
    const terminalRevert = await updateStaffReturnRequest({
      actor: staffAdmin,
      requestId: activeId,
      body: {
        status: 'under_review',
        warrantyStatus: 'inspecting',
      },
    });
    assert.equal(terminalRevert.status, 409);

    // Repeated refunded update with restock=true does NOT double-restock
    await updateStaffReturnRequest({
      actor: staffAdmin,
      requestId: activeId,
      body: {
        status: 'refunded',
        warrantyStatus: 'covered',
        refundAmount: product.price,
        restock: true,
      },
    });
    assert.equal(productRepo.findById(product.id)?.stock, initialStock + 1);

    // Customer & Staff listing + audit trail checks
    const customerList = listCustomerReturnRequests(customer.id);
    assert.equal(customerList.requests.length, 2);
    assert.equal(customerList.openCount, 0);

    const staffList = listStaffReturns(new URLSearchParams({ warrantyStatus: 'covered' }));
    assert.equal(staffList.items.length, 1);
    assert.equal(staffList.items[0].id, activeId);

    const audits = auditRepo.listPaginated({ entityType: 'return', page: 1, pageSize: 10 });
    assert.ok(audits.total >= 2);
  } finally {
    if (prevDbPath === undefined) {
      delete process.env.SQLITE_DB_PATH;
    } else {
      process.env.SQLITE_DB_PATH = prevDbPath;
    }
    fs.rmSync(tempDir, { recursive: true, force: true });
  }
});
