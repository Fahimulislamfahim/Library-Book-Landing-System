import { useEffect, useState } from 'react';
import { apiRequest } from './api.js';

export default function App() {
  const [user, setUser] = useState(null);
  const [tab, setTab] = useState('catalog');
  const [books, setBooks] = useState([]);
  const [myLoans, setMyLoans] = useState([]);
  const [allLoans, setAllLoans] = useState([]);
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('All');
  const [message, setMessage] = useState({ type: '', text: '' });

  // Auth form state
  const [authMode, setAuthMode] = useState('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  // Admin add book form state
  const [newBook, setNewBook] = useState({
    title: '',
    author: '',
    isbn: '',
    category: 'Software Engineering',
    publishedYear: 2024,
    totalCopies: 3,
    description: '',
  });

  useEffect(() => {
    const token = localStorage.getItem('token');
    if (token) {
      apiRequest('/auth/me')
        .then((data) => setUser(data.user))
        .catch(() => localStorage.removeItem('token'));
    }
    loadBooks();
  }, []);

  useEffect(() => {
    if (user) {
      loadMyLoans();
      if (user.role === 'admin') {
        loadAllLoans();
      }
    }
  }, [user]);

  async function loadBooks(q = search, cat = category) {
    try {
      const params = new URLSearchParams();
      if (q) params.set('search', q);
      if (cat && cat !== 'All') params.set('category', cat);
      const data = await apiRequest(`/books?${params.toString()}`);
      setBooks(data.books);
    } catch (err) {
      setMessage({ type: 'error', text: err.message });
    }
  }

  async function loadMyLoans() {
    try {
      const data = await apiRequest('/loans/my');
      setMyLoans(data.loans);
    } catch (err) {
      setMessage({ type: 'error', text: err.message });
    }
  }

  async function loadAllLoans() {
    try {
      const data = await apiRequest('/loans');
      setAllLoans(data.loans);
    } catch (err) {
      setMessage({ type: 'error', text: err.message });
    }
  }

  async function handleAuth(e) {
    e.preventDefault();
    setMessage({ type: '', text: '' });
    try {
      const endpoint = authMode === 'login' ? '/auth/login' : '/auth/register';
      const body = authMode === 'login' ? { email, password } : { name, email, password };
      const data = await apiRequest(endpoint, {
        method: 'POST',
        body: JSON.stringify(body),
      });
      localStorage.setItem('token', data.token);
      setUser(data.user);
      setEmail('');
      setPassword('');
      setName('');
      setMessage({ type: 'success', text: `Welcome, ${data.user.name}!` });
    } catch (err) {
      setMessage({ type: 'error', text: err.message });
    }
  }

  function handleLogout() {
    localStorage.removeItem('token');
    setUser(null);
    setMyLoans([]);
    setAllLoans([]);
    setTab('catalog');
  }

  async function handleBorrow(bookId) {
    setMessage({ type: '', text: '' });
    try {
      await apiRequest('/loans/borrow', {
        method: 'POST',
        body: JSON.stringify({ bookId }),
      });
      setMessage({ type: 'success', text: 'Book borrowed successfully!' });
      loadBooks();
      loadMyLoans();
      if (user?.role === 'admin') loadAllLoans();
    } catch (err) {
      setMessage({ type: 'error', text: err.message });
    }
  }

  async function handleReturn(loanId) {
    setMessage({ type: '', text: '' });
    try {
      const data = await apiRequest(`/loans/${loanId}/return`, { method: 'POST' });
      const fine = data.loan?.fine ?? 0;
      setMessage({
        type: fine > 0 ? 'error' : 'success',
        text: data.message || (fine > 0 ? `Returned late. Fine: ${fine} BDT` : 'Book returned successfully!'),
      });
      loadBooks();
      loadMyLoans();
      if (user?.role === 'admin') loadAllLoans();
    } catch (err) {
      setMessage({ type: 'error', text: err.message });
    }
  }

  async function handleAddBook(e) {
    e.preventDefault();
    setMessage({ type: '', text: '' });
    try {
      await apiRequest('/books', {
        method: 'POST',
        body: JSON.stringify(newBook),
      });
      setMessage({ type: 'success', text: 'Book added to catalog!' });
      setNewBook({
        title: '',
        author: '',
        isbn: '',
        category: 'Software Engineering',
        publishedYear: 2024,
        totalCopies: 3,
        description: '',
      });
      loadBooks();
    } catch (err) {
      setMessage({ type: 'error', text: err.message });
    }
  }

  async function handleDeleteBook(bookId) {
    try {
      await apiRequest(`/books/${bookId}`, { method: 'DELETE' });
      setMessage({ type: 'success', text: 'Book removed.' });
      loadBooks();
    } catch (err) {
      setMessage({ type: 'error', text: err.message });
    }
  }

  const categories = ['All', ...new Set(books.map((b) => b.category))];
  const activeLoanCount = myLoans.filter((l) => l.status !== 'RETURNED').length;

  return (
    <div className="container">
      <header className="header">
        <h1>Library Book Lending System</h1>
        <div className="header-right">
          {user ? (
            <>
              <span>{user.name}</span>
              <span className={`badge ${user.role === 'admin' ? 'badge-admin' : 'badge-user'}`}>
                {user.role}
              </span>
              <button className="btn btn-secondary" onClick={handleLogout}>
                Logout
              </button>
            </>
          ) : (
            <span className="book-meta" style={{ color: '#cbd5e1' }}>
              Sign in to borrow books
            </span>
          )}
        </div>
      </header>

      {message.text && (
        <div className={`alert ${message.type === 'error' ? 'alert-error' : 'alert-success'}`}>
          {message.text}
        </div>
      )}

      {!user && (
        <div className="card auth-box">
          <h2>{authMode === 'login' ? 'Sign In' : 'Create Account'}</h2>
          <p className="book-meta" style={{ marginTop: '0.25rem' }}>
            Demo accounts: <strong>admin@library.com</strong> / admin123 or{' '}
            <strong>alice@library.com</strong> / user123
          </p>
          <div style={{ display: 'flex', gap: '0.5rem', marginTop: '0.75rem' }}>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => {
                setAuthMode('login');
                setEmail('admin@library.com');
                setPassword('admin123');
              }}
            >
              Fill admin
            </button>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => {
                setAuthMode('login');
                setEmail('alice@library.com');
                setPassword('user123');
              }}
            >
              Fill User
            </button>
          </div>
          <form className="form-stack" onSubmit={handleAuth}>
            {authMode === 'register' && (
              <input
                type="text"
                placeholder="Full Name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
              />
            )}
            <input
              type="email"
              placeholder="Email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
            />
            <input
              type="password"
              placeholder="Password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
            />
            <button type="submit" className="btn btn-primary">
              {authMode === 'login' ? 'Sign In' : 'Register'}
            </button>
          </form>
          <button
            type="button"
            className="btn btn-secondary"
            style={{ marginTop: '0.75rem', width: '100%' }}
            onClick={() => setAuthMode(authMode === 'login' ? 'register' : 'login')}
          >
            {authMode === 'login' ? 'Need an account? Register' : 'Already have an account? Sign In'}
          </button>
        </div>
      )}

      <div className="tabs">
        <button
          className={`tab-btn ${tab === 'catalog' ? 'active' : ''}`}
          onClick={() => setTab('catalog')}
        >
          Catalog ({books.length})
        </button>
        {user && (
          <button
            className={`tab-btn ${tab === 'loans' ? 'active' : ''}`}
            onClick={() => setTab('loans')}
          >
            My Loans ({myLoans.length})
          </button>
        )}
        {user?.role === 'admin' && (
          <button
            className={`tab-btn ${tab === 'admin' ? 'active' : ''}`}
            onClick={() => setTab('admin')}
          >
            Admin Panel
          </button>
        )}
      </div>

      {tab === 'catalog' && (
        <>
          <div className="toolbar">
            <input
              type="text"
              placeholder="Search title, author, or ISBN..."
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                loadBooks(e.target.value, category);
              }}
              style={{ flex: '1 1 240px' }}
            />
            <select
              value={category}
              onChange={(e) => {
                setCategory(e.target.value);
                loadBooks(search, e.target.value);
              }}
            >
              {categories.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          </div>

          <div className="grid">
            {books.map((book) => (
              <div key={book.id} className="card book-card">
                <div>
                  <div className="book-title">{book.title}</div>
                  <div className="book-meta">
                    {book.author} • {book.publishedYear}
                  </div>
                  <div className="book-meta" style={{ marginTop: '0.25rem' }}>
                    {book.category} • ISBN: {book.isbn}
                  </div>
                  {book.description && (
                    <p style={{ fontSize: '0.875rem', marginTop: '0.5rem' }}>{book.description}</p>
                  )}
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span className={`badge ${book.availableCopies > 0 ? 'badge-ok' : 'badge-warn'}`}>
                    {book.availableCopies} / {book.totalCopies} available
                  </span>
                  {user && (
                    <button
                      className="btn btn-primary"
                      disabled={book.availableCopies < 1}
                      onClick={() => handleBorrow(book.id)}
                    >
                      Borrow
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </>
      )}

      {tab === 'loans' && user && (
        <div className="card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
            <h2>My Borrowed Books</h2>
            <span className={`badge ${activeLoanCount >= 3 ? 'badge-warn' : 'badge-user'}`}>
              {activeLoanCount} / 3 active loans
            </span>
          </div>
          <table>
            <thead>
              <tr>
                <th>Book</th>
                <th>Borrowed</th>
                <th>Due Date</th>
                <th>Status</th>
                <th>Fine</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {myLoans.map((loan) => {
                const isOverdue = loan.status !== 'RETURNED' && new Date(loan.dueDate) < new Date();
                return (
                  <tr key={loan.id}>
                    <td>{loan.book.title}</td>
                    <td>{new Date(loan.borrowedAt).toLocaleDateString()}</td>
                    <td>{new Date(loan.dueDate).toLocaleDateString()}</td>
                    <td>
                      <span
                        className={`badge ${
                          loan.status === 'RETURNED'
                            ? 'badge-ok'
                            : isOverdue
                            ? 'badge-warn'
                            : 'badge-user'
                        }`}
                      >
                        {loan.status === 'RETURNED' ? 'RETURNED' : isOverdue ? 'OVERDUE' : loan.status}
                      </span>
                    </td>
                    <td>
                      {loan.fine > 0 ? (
                        <span className="badge badge-warn">{loan.fine} BDT</span>
                      ) : (
                        <span className="book-meta">—</span>
                      )}
                    </td>
                    <td>
                      {loan.status !== 'RETURNED' && (
                        <button className="btn btn-secondary" onClick={() => handleReturn(loan.id)}>
                          Return
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {tab === 'admin' && user?.role === 'admin' && (
        <div style={{ display: 'grid', gap: '1.5rem' }}>
          <div className="card">
            <h2>Add New Book</h2>
            <form className="form-stack" onSubmit={handleAddBook}>
              <input
                type="text"
                placeholder="Title"
                value={newBook.title}
                onChange={(e) => setNewBook({ ...newBook, title: e.target.value })}
                required
              />
              <input
                type="text"
                placeholder="Author"
                value={newBook.author}
                onChange={(e) => setNewBook({ ...newBook, author: e.target.value })}
                required
              />
              <input
                type="text"
                placeholder="ISBN"
                value={newBook.isbn}
                onChange={(e) => setNewBook({ ...newBook, isbn: e.target.value })}
                required
              />
              <input
                type="text"
                placeholder="Category"
                value={newBook.category}
                onChange={(e) => setNewBook({ ...newBook, category: e.target.value })}
                required
              />
              <input
                type="number"
                placeholder="Published Year"
                value={newBook.publishedYear}
                onChange={(e) => setNewBook({ ...newBook, publishedYear: Number(e.target.value) })}
                required
              />
              <input
                type="number"
                min="1"
                placeholder="Total Copies"
                value={newBook.totalCopies}
                onChange={(e) => setNewBook({ ...newBook, totalCopies: Number(e.target.value) })}
                required
              />
              <textarea
                placeholder="Description (optional)"
                value={newBook.description}
                onChange={(e) => setNewBook({ ...newBook, description: e.target.value })}
              />
              <button type="submit" className="btn btn-primary">
                Add Book
              </button>
            </form>
          </div>

          <div className="card">
            <h2 style={{ marginBottom: '1rem' }}>Manage Catalog</h2>
            <table>
              <thead>
                <tr>
                  <th>Title</th>
                  <th>Author</th>
                  <th>Copies</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {books.map((book) => (
                  <tr key={book.id}>
                    <td>{book.title}</td>
                    <td>{book.author}</td>
                    <td>
                      {book.availableCopies}/{book.totalCopies}
                    </td>
                    <td>
                      <button className="btn btn-danger" onClick={() => handleDeleteBook(book.id)}>
                        Delete
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="card">
            <h2 style={{ marginBottom: '1rem' }}>All User Loans</h2>
            <table>
              <thead>
                <tr>
                  <th>User</th>
                  <th>Role</th>
                  <th>Book</th>
                  <th>Status</th>
                  <th>Due Date</th>
                </tr>
              </thead>
              <tbody>
                {allLoans.map((loan) => (
                  <tr key={loan.id}>
                    <td>{loan.user.name}</td>
                    <td>{loan.user.role}</td>
                    <td>{loan.book.title}</td>
                    <td>{loan.status}</td>
                    <td>{new Date(loan.dueDate).toLocaleDateString()}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}