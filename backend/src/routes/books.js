import { Router } from 'express';
import prisma from '../lib/prisma.js';
import { authenticate, requireRole } from '../middleware/auth.js';

const router = Router();

const ISBN_DIGITS_REGEX = /^\d{10}$|^\d{13}$/;
const PAGE_LIMIT = 5;

function normalizeIsbn(raw) {
  return String(raw).trim().replace(/[-\s]/g, '');
}

async function isDuplicateIsbn(trimmedIsbn, excludeBookId = null) {
  const normalizedTarget = normalizeIsbn(trimmedIsbn);
  const books = await prisma.book.findMany({
    select: { id: true, isbn: true },
  });
  return books.some(
    (b) => b.id !== excludeBookId && normalizeIsbn(b.isbn) === normalizedTarget
  );
}

// F4: Search (title/author, case-insensitive, partial match), Sort (title/year), Pagination (5 per page)
router.get('/', async (req, res) => {
  try {
    const { search, category, sortBy, order } = req.query;
    const page = Math.max(1, parseInt(req.query.page, 10) || 1);
    const sortOrder = String(order).toLowerCase() === 'desc' ? 'desc' : 'asc';

    const where = {};
    if (category && category !== 'All') {
      where.category = String(category);
    }

    let matching = await prisma.book.findMany({
      where,
      orderBy: { createdAt: 'desc' },
    });

    if (search && String(search).trim() !== '') {
      const q = String(search).trim().toLowerCase();
      matching = matching.filter(
        (b) =>
          b.title.toLowerCase().includes(q) ||
          b.author.toLowerCase().includes(q)
      );
    }

    if (sortBy === 'title') {
      matching.sort((a, b) => {
        const cmp = a.title.localeCompare(b.title, undefined, { sensitivity: 'base' });
        return sortOrder === 'desc' ? -cmp : cmp;
      });
    } else if (sortBy === 'year' || sortBy === 'publishedYear') {
      matching.sort((a, b) => {
        const cmp = a.publishedYear - b.publishedYear;
        if (cmp !== 0) return sortOrder === 'desc' ? -cmp : cmp;
        return a.title.localeCompare(b.title, undefined, { sensitivity: 'base' });
      });
    }

    const totalBooks = matching.length;
    const totalPages = Math.max(1, Math.ceil(totalBooks / PAGE_LIMIT));
    const safePage = Math.min(page, totalPages);
    const skip = (safePage - 1) * PAGE_LIMIT;
    const books = matching.slice(skip, skip + PAGE_LIMIT);

    res.json({
      books,
      page: safePage,
      totalPages,
      totalBooks,
      limit: PAGE_LIMIT,
    });
  } catch (err) {
    console.error('List books error:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

router.get('/:id', async (req, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id < 1) {
      return res.status(400).json({ error: 'Invalid book ID' });
    }

    const book = await prisma.book.findUnique({ where: { id } });
    if (!book) {
      return res.status(404).json({ error: 'Book not found' });
    }
    res.json({ book });
  } catch (err) {
    console.error('Get book error:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// F3: Add book (Admin only)
router.post('/', authenticate, requireRole('admin'), async (req, res) => {
  try {
    const {
      title,
      author,
      isbn,
      category,
      publishedYear,
      year,
      totalCopies,
      total_copies,
      description,
    } = req.body;

    const resolvedYear = publishedYear ?? year;
    const resolvedCopies = totalCopies ?? total_copies;
    const trimmedTitle = typeof title === 'string' ? title.trim() : '';
    const trimmedAuthor = typeof author === 'string' ? author.trim() : '';
    const trimmedIsbn = typeof isbn === 'string' ? isbn.trim() : '';
    const trimmedCategory =
      typeof category === 'string' && category.trim() ? category.trim() : 'General';

    if (!trimmedTitle || !trimmedAuthor || !trimmedIsbn || resolvedYear === undefined || resolvedYear === '') {
      return res.status(400).json({
        error: 'title, author, isbn, and publishedYear are required',
      });
    }

    if (!ISBN_DIGITS_REGEX.test(normalizeIsbn(trimmedIsbn))) {
      return res.status(400).json({
        error: 'ISBN must be a valid 10 or 13 digit number',
      });
    }

    const parsedYear = Number(resolvedYear);
    if (!Number.isInteger(parsedYear) || parsedYear < 0) {
      return res.status(400).json({ error: 'publishedYear must be a valid integer' });
    }

    const parsedCopies = resolvedCopies !== undefined && resolvedCopies !== '' ? Number(resolvedCopies) : 1;
    if (!Number.isInteger(parsedCopies) || parsedCopies < 1) {
      return res.status(400).json({ error: 'totalCopies must be an integer of at least 1' });
    }

    if (await isDuplicateIsbn(trimmedIsbn)) {
      return res.status(409).json({ error: 'A book with this ISBN already exists' });
    }

    const book = await prisma.book.create({
      data: {
        title: trimmedTitle,
        author: trimmedAuthor,
        isbn: trimmedIsbn,
        category: trimmedCategory,
        publishedYear: parsedYear,
        totalCopies: parsedCopies,
        availableCopies: parsedCopies,
        description: description ? String(description).trim() : null,
      },
    });
    res.status(201).json({ book });
  } catch (err) {
    if (err.code === 'P2002') {
      return res.status(409).json({ error: 'A book with this ISBN already exists' });
    }
    console.error('Create book error:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// F3: Edit book (Admin only)
router.put('/:id', authenticate, requireRole('admin'), async (req, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id < 1) {
      return res.status(400).json({ error: 'Invalid book ID' });
    }

    const existing = await prisma.book.findUnique({ where: { id } });
    if (!existing) {
      return res.status(404).json({ error: 'Book not found' });
    }

    const {
      title,
      author,
      isbn,
      category,
      publishedYear,
      year,
      totalCopies,
      total_copies,
      description,
    } = req.body;

    const resolvedYear = publishedYear !== undefined ? publishedYear : year;
    const resolvedCopies = totalCopies !== undefined ? totalCopies : total_copies;

    let nextIsbn = existing.isbn;
    if (isbn !== undefined) {
      const trimmedIsbn = String(isbn).trim();
      if (!ISBN_DIGITS_REGEX.test(normalizeIsbn(trimmedIsbn))) {
        return res.status(400).json({
          error: 'ISBN must be a valid 10 or 13 digit number',
        });
      }
      if (await isDuplicateIsbn(trimmedIsbn, id)) {
        return res.status(409).json({ error: 'A book with this ISBN already exists' });
      }
      nextIsbn = trimmedIsbn;
    }

    let nextYear = existing.publishedYear;
    if (resolvedYear !== undefined && resolvedYear !== '') {
      const parsedYear = Number(resolvedYear);
      if (!Number.isInteger(parsedYear) || parsedYear < 0) {
        return res.status(400).json({ error: 'publishedYear must be a valid integer' });
      }
      nextYear = parsedYear;
    }

    let nextTotalCopies = existing.totalCopies;
    let nextAvailableCopies = existing.availableCopies;
    if (resolvedCopies !== undefined && resolvedCopies !== '') {
      const parsedCopies = Number(resolvedCopies);
      if (!Number.isInteger(parsedCopies) || parsedCopies < 0) {
        return res.status(400).json({ error: 'totalCopies must be a non-negative integer' });
      }

      const activeLoansCount = await prisma.loan.count({
        where: { bookId: id, returnedAt: null },
      });

      if (parsedCopies < activeLoansCount) {
        return res.status(400).json({
          error: `Total copies (${parsedCopies}) cannot be below the number currently on loan (${activeLoansCount})`,
        });
      }

      if (parsedCopies < 1) {
        return res.status(400).json({ error: 'totalCopies must be an integer of at least 1' });
      }

      nextTotalCopies = parsedCopies;
      nextAvailableCopies = parsedCopies - activeLoansCount;
    }

    const nextTitle = title !== undefined ? String(title).trim() : existing.title;
    const nextAuthor = author !== undefined ? String(author).trim() : existing.author;
    if (!nextTitle || !nextAuthor) {
      return res.status(400).json({ error: 'title and author cannot be empty' });
    }

    const book = await prisma.book.update({
      where: { id },
      data: {
        title: nextTitle,
        author: nextAuthor,
        isbn: nextIsbn,
        category: category !== undefined && String(category).trim() ? String(category).trim() : existing.category,
        publishedYear: nextYear,
        totalCopies: nextTotalCopies,
        availableCopies: nextAvailableCopies,
        description: description !== undefined ? (description ? String(description).trim() : null) : existing.description,
      },
    });
    res.json({ book });
  } catch (err) {
    if (err.code === 'P2002') {
      return res.status(409).json({ error: 'A book with this ISBN already exists' });
    }
    console.error('Update book error:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// F3: Delete book (Admin only)
router.delete('/:id', authenticate, requireRole('admin'), async (req, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id < 1) {
      return res.status(400).json({ error: 'Invalid book ID' });
    }

    const existing = await prisma.book.findUnique({ where: { id } });
    if (!existing) {
      return res.status(404).json({ error: 'Book not found' });
    }

    const activeLoansCount = await prisma.loan.count({
      where: { bookId: id, returnedAt: null },
    });

    if (activeLoansCount > 0) {
      return res.status(400).json({
        error: `Cannot delete book: ${activeLoansCount} copy/copies currently on loan`,
      });
    }

    await prisma.book.delete({ where: { id } });
    res.json({ message: 'Book deleted successfully' });
  } catch (err) {
    if (err.code === 'P2025') {
      return res.status(404).json({ error: 'Book not found' });
    }
    console.error('Delete book error:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

export default router;
