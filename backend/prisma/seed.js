import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

async function main() {
  console.log('Seeding database with sample users (User, admin), books, and loans...');

  const adminPassword = await bcrypt.hash('admin123', 10);
  const userPassword = await bcrypt.hash('user123', 10);

  const adminUser = await prisma.user.upsert({
    where: { email: 'admin@library.com' },
    update: {},
    create: {
      name: 'Library Admin',
      email: 'admin@library.com',
      password: adminPassword,
      role: 'admin',
    },
  });

  const regularUser1 = await prisma.user.upsert({
    where: { email: 'alice@library.com' },
    update: {},
    create: {
      name: 'Alice Johnson',
      email: 'alice@library.com',
      password: userPassword,
      role: 'User',
    },
  });

  const regularUser2 = await prisma.user.upsert({
    where: { email: 'bob@library.com' },
    update: {},
    create: {
      name: 'Bob Smith',
      email: 'bob@library.com',
      password: userPassword,
      role: 'User',
    },
  });

  const booksData = [
    {
      title: 'Clean Code',
      author: 'Robert C. Martin',
      isbn: '978-0132350884',
      category: 'Software Engineering',
      publishedYear: 2008,
      totalCopies: 4,
      availableCopies: 3,
      description: 'A Handbook of Agile Software Craftsmanship.',
    },
    {
      title: 'Designing Data-Intensive Applications',
      author: 'Martin Kleppmann',
      isbn: '978-1449373320',
      category: 'Distributed Systems',
      publishedYear: 2017,
      totalCopies: 3,
      availableCopies: 2,
      description: 'The big ideas behind reliable, scalable, and maintainable systems.',
    },
    {
      title: 'The Pragmatic Programmer',
      author: 'David Thomas & Andrew Hunt',
      isbn: '978-0135957059',
      category: 'Software Engineering',
      publishedYear: 2019,
      totalCopies: 5,
      availableCopies: 5,
      description: 'Your Journey To Mastery, 20th Anniversary Edition.',
    },
    {
      title: 'Atomic Habits',
      author: 'James Clear',
      isbn: '978-0735211292',
      category: 'Self-Development',
      publishedYear: 2018,
      totalCopies: 3,
      availableCopies: 2,
      description: 'An easy & proven way to build good habits & break bad ones.',
    },
    {
      title: 'Dune',
      author: 'Frank Herbert',
      isbn: '978-0441172719',
      category: 'Science Fiction',
      publishedYear: 1965,
      totalCopies: 2,
      availableCopies: 2,
      description: 'Epic science fiction novel set on the desert planet Arrakis.',
    },
    {
      title: 'Introduction to Algorithms',
      author: 'Thomas H. Cormen',
      isbn: '978-0262046305',
      category: 'Computer Science',
      publishedYear: 2022,
      totalCopies: 3,
      availableCopies: 3,
      description: 'Comprehensive guide to modern algorithms and data structures.',
    },
  ];

  const books = [];
  for (const book of booksData) {
    const upserted = await prisma.book.upsert({
      where: { isbn: book.isbn },
      update: {},
      create: book,
    });
    books.push(upserted);
  }

  // Create sample loans only if none exist yet so re-running seed is idempotent
  const existingLoansCount = await prisma.loan.count();
  if (existingLoansCount === 0) {
    const now = new Date();
    const in14Days = new Date(now.getTime() + 14 * 24 * 60 * 60 * 1000);
    const twoDaysAgo = new Date(now.getTime() - 2 * 24 * 60 * 60 * 1000);
    const tenDaysAgo = new Date(now.getTime() - 10 * 24 * 60 * 60 * 1000);

    await prisma.loan.createMany({
      data: [
        {
          userId: regularUser1.id,
          bookId: books[0].id, // Clean Code
          borrowedAt: tenDaysAgo,
          dueDate: in14Days,
          status: 'BORROWED',
        },
        {
          userId: regularUser1.id,
          bookId: books[1].id, // DDIA
          borrowedAt: tenDaysAgo,
          dueDate: twoDaysAgo,
          status: 'OVERDUE',
        },
        {
          userId: regularUser2.id,
          bookId: books[3].id, // Atomic Habits
          borrowedAt: tenDaysAgo,
          dueDate: in14Days,
          status: 'BORROWED',
        },
        {
          userId: regularUser2.id,
          bookId: books[2].id, // Pragmatic Programmer (already returned)
          borrowedAt: tenDaysAgo,
          dueDate: in14Days,
          returnedAt: twoDaysAgo,
          status: 'RETURNED',
        },
      ],
    });
  }

  console.log('Seed completed successfully!');
  console.log('Sample accounts:');
  console.log(`  admin -> ${adminUser.email} / admin123 (role: ${adminUser.role})`);
  console.log(`  User  -> ${regularUser1.email} / user123 (role: ${regularUser1.role})`);
  console.log(`  User  -> ${regularUser2.email} / user123 (role: ${regularUser2.role})`);
}

main()
  .catch((error) => {
    console.error('Error seeding database:', error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
