import { Router } from 'express';
import prisma from '../lib/prisma.js';
import { authenticate, requireRole } from '../middleware/auth.js';

const router = Router();

router.get('/', async (req, res) => {
  try {
    const { search, category } = req.query;
    const where = {};

    if (search) {
      where.OR = [
        { title: { contains: String(search) } },
        { author: { contains: String(search) } },
        { isbn: { contains: String(search) } },
      ];
    }
    if (category && category !== 'All') {
      where.category = String(category);
    }

    const books = await prisma.book.findMany({
      where,
      orderBy: { createdAt: 'desc' },
    });
    res.json({ books });
  } catch (err) {
    console.error('List books error:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

router.get('/:id', async (req, res) => {
  try {
    const id = Number(req.params.id);
    if (Number.isNaN(id)) {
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

router.post('/', authenticate, requireRole('admin'), async (req, res) => {
  try {
    const { title, author, isbn, category, publishedYear, totalCopies, description } = req.body;
    if (!title || !author || !isbn || !category || !publishedYear) {
      return res.status(400).json({ error: 'title, author, isbn, category, and publishedYear are required' });
    }

    const copies = Number(totalCopies) > 0 ? Number(totalCopies) : 1;
    const book = await prisma.book.create({
      data: {
        title,
        author,
        isbn,
        category,
        publishedYear: Number(publishedYear),
        totalCopies: copies,
        availableCopies: copies,
        description: description || null,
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

router.put('/:id', authenticate, requireRole('admin'), async (req, res) => {
  try {
    const id = Number(req.params.id);
    if (Number.isNaN(id)) {
      return res.status(400).json({ error: 'Invalid book ID' });
    }

    const existing = await prisma.book.findUnique({ where: { id } });
    if (!existing) {
      return res.status(404).json({ error: 'Book not found' });
    }

    const { title, author, isbn, category, publishedYear, totalCopies, availableCopies, description } = req.body;
    const book = await prisma.book.update({
      where: { id },
      data: {
        title: title ?? existing.title,
        author: author ?? existing.author,
        isbn: isbn ?? existing.isbn,
        category: category ?? existing.category,
        publishedYear: publishedYear !== undefined ? Number(publishedYear) : existing.publishedYear,
        totalCopies: totalCopies !== undefined ? Number(totalCopies) : existing.totalCopies,
        availableCopies: availableCopies !== undefined ? Number(availableCopies) : existing.availableCopies,
        description: description !== undefined ? description : existing.description,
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

router.delete('/:id', authenticate, requireRole('admin'), async (req, res) => {
  try {
    const id = Number(req.params.id);
    if (Number.isNaN(id)) {
      return res.status(400).json({ error: 'Invalid book ID' });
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
