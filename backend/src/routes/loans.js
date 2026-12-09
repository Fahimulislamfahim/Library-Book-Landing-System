import { Router } from 'express';
import prisma from '../lib/prisma.js';
import { authenticate, requireRole } from '../middleware/auth.js';

const router = Router();

const MAX_ACTIVE_LOANS = 3;
const FINE_PER_DAY = 5;

// Pure function, easy to explain/test on its own: days late * 5 BDT, 0 if on time or early.
export function calculateFine(dueDate, returnedAt) {
  const msLate = new Date(returnedAt) - new Date(dueDate);
  if (msLate <= 0) return 0;
  const daysLate = Math.ceil(msLate / (24 * 60 * 60 * 1000));
  return daysLate * FINE_PER_DAY;
}

router.get('/my', authenticate, async (req, res) => {
  try {
    const loans = await prisma.loan.findMany({
      where: { userId: req.user.id },
      include: { book: true },
      orderBy: { borrowedAt: 'desc' },
    });
    res.json({ loans });
  } catch (err) {
    console.error('My loans error:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

router.get('/', authenticate, requireRole('admin'), async (req, res) => {
  try {
    const loans = await prisma.loan.findMany({
      include: {
        book: true,
        user: { select: { id: true, name: true, email: true, role: true } },
      },
      orderBy: { borrowedAt: 'desc' },
    });
    res.json({ loans });
  } catch (err) {
    console.error('All loans error:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

router.post('/borrow', authenticate, requireRole('member', 'admin'), async (req, res) => {
  try {
    const bookId = Number(req.body.bookId);
    if (Number.isNaN(bookId)) {
      return res.status(400).json({ error: 'Valid bookId is required' });
    }

    const result = await prisma.$transaction(async (tx) => {
      const book = await tx.book.findUnique({ where: { id: bookId } });
      if (!book) {
        return { status: 404, error: 'Book not found' };
      }
      if (book.availableCopies < 1) {
        return { status: 400, error: 'No available copies left to borrow' };
      }

      const activeLoan = await tx.loan.findFirst({
        where: {
          userId: req.user.id,
          bookId,
          status: { in: ['BORROWED', 'OVERDUE'] },
        },
      });
      if (activeLoan) {
        return { status: 409, error: 'You already have an active loan for this book' };
      }

      const activeLoanCount = await tx.loan.count({
        where: {
          userId: req.user.id,
          status: { in: ['BORROWED', 'OVERDUE'] },
        },
      });
      if (activeLoanCount >= MAX_ACTIVE_LOANS) {
        return { status: 400, error: `You already have ${MAX_ACTIVE_LOANS} active loans. Return a book before borrowing another.` };
      }

      const dueDate = new Date(Date.now() + 14 * 24 * 60 * 60 * 1000);
      const loan = await tx.loan.create({
        data: {
          userId: req.user.id,
          bookId,
          dueDate,
          status: 'BORROWED',
        },
        include: { book: true },
      });

      await tx.book.update({
        where: { id: bookId },
        data: { availableCopies: { decrement: 1 } },
      });

      return { status: 201, loan };
    });

    if (result.error) {
      return res.status(result.status).json({ error: result.error });
    }
    res.status(201).json({ loan: result.loan });
  } catch (err) {
    console.error('Borrow error:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

router.post('/:id/return', authenticate, requireRole('member', 'admin'), async (req, res) => {
  try {
    const loanId = Number(req.params.id);
    if (Number.isNaN(loanId)) {
      return res.status(400).json({ error: 'Invalid loan ID' });
    }

    const result = await prisma.$transaction(async (tx) => {
      const loan = await tx.loan.findUnique({ where: { id: loanId } });
      if (!loan) {
        return { status: 404, error: 'Loan not found' };
      }
      if (loan.userId !== req.user.id && req.user.role !== 'admin') {
        return { status: 403, error: 'Forbidden: cannot return another user loan' };
      }
      if (loan.status === 'RETURNED') {
        return { status: 400, error: 'Book has already been returned' };
      }

      const returnedAt = new Date();
      const fine = calculateFine(loan.dueDate, returnedAt);

      const updatedLoan = await tx.loan.update({
        where: { id: loanId },
        data: {
          status: 'RETURNED',
          returnedAt,
          fine,
        },
        include: { book: true },
      });

      await tx.book.update({
        where: { id: loan.bookId },
        data: { availableCopies: { increment: 1 } },
      });

      return { status: 200, loan: updatedLoan, fine };
    });

    if (result.error) {
      return res.status(result.status).json({ error: result.error });
    }
    res.json({
      loan: result.loan,
      message: result.fine > 0 ? `Returned late. Fine: ${result.fine} BDT` : 'Returned on time',
    });
  } catch (err) {
    console.error('Return error:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

export default router;