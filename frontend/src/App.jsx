import { useEffect, useState } from 'react';
import {
  Alert,
  AppBar,
  Box,
  Button,
  Card,
  CardActions,
  CardContent,
  Chip,
  Container,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  FormControl,
  Grid,
  InputLabel,
  MenuItem,
  Paper,
  Select,
  Stack,
  Tab,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Tabs,
  TextField,
  Toolbar,
  Typography,
} from '@mui/material';
import { apiRequest } from './api.js';

const EMPTY_BOOK = {
  title: '',
  author: '',
  isbn: '',
  category: 'Software Engineering',
  publishedYear: 2024,
  totalCopies: 3,
  description: '',
};

export default function App() {
  const [user, setUser] = useState(null);
  const [tab, setTab] = useState(0);
  const [books, setBooks] = useState([]);
  const [myLoans, setMyLoans] = useState([]);
  const [search, setSearch] = useState('');
  const [sortBy, setSortBy] = useState('');
  const [order, setOrder] = useState('asc');
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalBooks, setTotalBooks] = useState(0);
  const [alert, setAlert] = useState({ severity: 'info', text: '' });

  // F1: Registration & Login state
  const [authMode, setAuthMode] = useState('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  // F2: Admin book management state
  const [newBook, setNewBook] = useState(EMPTY_BOOK);
  const [editingBook, setEditingBook] = useState(null);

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
    } else {
      setMyLoans([]);
    }
  }, [user]);

  async function loadBooks({
    q = search,
    sort = sortBy,
    ord = order,
    pg = page,
  } = {}) {
    try {
      const params = new URLSearchParams();
      if (q.trim()) params.set('search', q.trim());
      if (sort) {
        params.set('sortBy', sort);
        params.set('order', ord);
      }
      params.set('page', String(pg));
      const data = await apiRequest(`/books?${params.toString()}`);
      setBooks(data.books);
      setPage(data.page ?? pg);
      setTotalPages(data.totalPages ?? 1);
      setTotalBooks(data.totalBooks ?? data.books.length);
    } catch (err) {
      setAlert({ severity: 'error', text: err.message });
    }
  }

  async function loadMyLoans() {
    try {
      const data = await apiRequest('/loans/my');
      setMyLoans(data.loans);
    } catch (err) {
      setAlert({ severity: 'error', text: err.message });
    }
  }

  async function handleAuthSubmit(e) {
    e.preventDefault();
    setAlert({ severity: 'info', text: '' });

    if (authMode === 'register' && password.length < 8) {
      setAlert({ severity: 'error', text: 'Password must be at least 8 characters.' });
      return;
    }

    try {
      const endpoint = authMode === 'login' ? '/auth/login' : '/auth/register';
      const payload = authMode === 'login' ? { email, password } : { name, email, password };
      const data = await apiRequest(endpoint, {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      localStorage.setItem('token', data.token);
      setUser(data.user);
      setName('');
      setEmail('');
      setPassword('');
      setAlert({
        severity: 'success',
        text: `Signed in as ${data.user.name} (${data.user.role})`,
      });
    } catch (err) {
      setAlert({ severity: 'error', text: err.message });
    }
  }

  async function handleLogout() {
    try {
      await apiRequest('/auth/logout', { method: 'POST' });
    } catch {
      // Clear local session even if token already expired
    }
    localStorage.removeItem('token');
    setUser(null);
    setTab(0);
    setAlert({ severity: 'info', text: 'You have been logged out.' });
  }

  async function handleAddBook(e) {
    e.preventDefault();
    setAlert({ severity: 'info', text: '' });
    try {
      await apiRequest('/books', {
        method: 'POST',
        body: JSON.stringify(newBook),
      });
      setNewBook(EMPTY_BOOK);
      setAlert({ severity: 'success', text: 'Book added successfully.' });
      loadBooks();
    } catch (err) {
      setAlert({ severity: 'error', text: err.message });
    }
  }

  async function handleSaveEdit() {
    if (!editingBook) return;
    try {
      await apiRequest(`/books/${editingBook.id}`, {
        method: 'PUT',
        body: JSON.stringify({
          title: editingBook.title,
          author: editingBook.author,
          isbn: editingBook.isbn,
          category: editingBook.category,
          publishedYear: Number(editingBook.publishedYear),
          totalCopies: Number(editingBook.totalCopies),
          description: editingBook.description ?? '',
        }),
      });
      setEditingBook(null);
      setAlert({ severity: 'success', text: 'Book updated successfully.' });
      loadBooks();
    } catch (err) {
      setAlert({ severity: 'error', text: err.message });
    }
  }

  async function handleDeleteBook(bookId) {
    try {
      await apiRequest(`/books/${bookId}`, { method: 'DELETE' });
      setAlert({ severity: 'success', text: 'Book deleted.' });
      loadBooks();
    } catch (err) {
      setAlert({ severity: 'error', text: err.message });
    }
  }

  const activeLoanCount = myLoans.filter((loan) => loan.status !== 'RETURNED').length;

  async function handleBorrow(bookId) {
    try {
      await apiRequest('/loans/borrow', {
        method: 'POST',
        body: JSON.stringify({ bookId }),
      });
      setAlert({ severity: 'success', text: 'Book borrowed.' });
      loadBooks();
      loadMyLoans();
    } catch (err) {
      setAlert({ severity: 'error', text: err.message });
    }
  }

  async function handleReturn(loanId) {
    try {
      const data = await apiRequest(`/loans/${loanId}/return`, { method: 'POST' });
      const fine = data.loan?.fine ?? data.fine ?? 0;
      setAlert({
        severity: fine > 0 ? 'warning' : 'success',
        text:
          data.message ||
          (fine > 0 ? `Returned late. Fine: ${fine} BDT` : 'Book returned successfully.'),
      });
      loadBooks();
      loadMyLoans();
    } catch (err) {
      setAlert({ severity: 'error', text: err.message });
    }
  }

  return (
    <Box sx={{ minHeight: '100vh', bgcolor: 'background.default' }}>
      <AppBar position="static">
        <Toolbar>
          <Typography variant="h6" sx={{ flexGrow: 1 }}>
            Library Book Lending System
          </Typography>
          {user ? (
            <Stack direction="row" spacing={1.5} alignItems="center">
              <Typography variant="body2">{user.name}</Typography>
              <Chip
                label={user.role}
                size="small"
                color={user.role === 'admin' ? 'warning' : 'secondary'}
              />
              <Button color="inherit" variant="outlined" size="small" onClick={handleLogout}>
                Logout
              </Button>
            </Stack>
          ) : (
            <Typography variant="body2">Not signed in</Typography>
          )}
        </Toolbar>
      </AppBar>

      <Container maxWidth="lg" sx={{ py: 3 }}>
        {alert.text && (
          <Alert
            severity={alert.severity}
            onClose={() => setAlert({ severity: 'info', text: '' })}
            sx={{ mb: 2 }}
          >
            {alert.text}
          </Alert>
        )}

        {!user && (
          <Paper sx={{ p: 3, maxWidth: 440, mx: 'auto', mb: 4 }}>
            <Typography variant="h5" gutterBottom>
              {authMode === 'login' ? 'Sign In' : 'Register'}
            </Typography>
            <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
              Seeded accounts: admin@library.com / admin1234 or alice@library.com / member1234
            </Typography>

            <Stack direction="row" spacing={1} sx={{ mb: 2 }}>
              <Button
                size="small"
                variant="outlined"
                onClick={() => {
                  setAuthMode('login');
                  setEmail('admin@library.com');
                  setPassword('admin1234');
                }}
              >
                Demo Admin
              </Button>
              <Button
                size="small"
                variant="outlined"
                onClick={() => {
                  setAuthMode('login');
                  setEmail('alice@library.com');
                  setPassword('member1234');
                }}
              >
                Demo Member
              </Button>
            </Stack>

            <Box component="form" onSubmit={handleAuthSubmit}>
              <Stack spacing={2}>
                {authMode === 'register' && (
                  <TextField
                    label="Full Name"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    required
                    fullWidth
                  />
                )}
                <TextField
                  label="Email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                  fullWidth
                />
                <TextField
                  label="Password (min 8 chars)"
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                  fullWidth
                />
                <Button type="submit" variant="contained" fullWidth>
                  {authMode === 'login' ? 'Sign In' : 'Create Member Account'}
                </Button>
                <Button
                  type="button"
                  onClick={() => setAuthMode(authMode === 'login' ? 'register' : 'login')}
                >
                  {authMode === 'login'
                    ? 'Need an account? Register'
                    : 'Already have an account? Sign In'}
                </Button>
              </Stack>
            </Box>
          </Paper>
        )}

        <Tabs value={tab} onChange={(_, v) => setTab(v)} sx={{ mb: 3 }}>
          <Tab label={`Catalog (${totalBooks})`} />
          {user && <Tab label={`My Loans (${myLoans.length})`} />}
          {user?.role === 'admin' && <Tab label="Admin: Manage Books" />}
        </Tabs>

        {tab === 0 && (
          <Box>
            <Grid container spacing={2} sx={{ mb: 3 }}>
              <Grid size={{ xs: 12, md: 6 }}>
                <TextField
                  label="Search by title or author"
                  value={search}
                  onChange={(e) => {
                    const nextSearch = e.target.value;
                    setSearch(nextSearch);
                    setPage(1);
                    loadBooks({ q: nextSearch, pg: 1 });
                  }}
                  fullWidth
                  sx={{ bgcolor: 'background.paper' }}
                />
              </Grid>
              <Grid size={{ xs: 6, md: 3 }}>
                <FormControl fullWidth sx={{ bgcolor: 'background.paper' }}>
                  <InputLabel id="sort-by-label">Sort By</InputLabel>
                  <Select
                    labelId="sort-by-label"
                    label="Sort By"
                    value={sortBy}
                    onChange={(e) => {
                      const nextSort = e.target.value;
                      setSortBy(nextSort);
                      setPage(1);
                      loadBooks({ sort: nextSort, pg: 1 });
                    }}
                  >
                    <MenuItem value="">Default</MenuItem>
                    <MenuItem value="title">Title</MenuItem>
                    <MenuItem value="year">Year</MenuItem>
                  </Select>
                </FormControl>
              </Grid>
              <Grid size={{ xs: 6, md: 3 }}>
                <FormControl fullWidth sx={{ bgcolor: 'background.paper' }} disabled={!sortBy}>
                  <InputLabel id="sort-order-label">Order</InputLabel>
                  <Select
                    labelId="sort-order-label"
                    label="Order"
                    value={order}
                    onChange={(e) => {
                      const nextOrder = e.target.value;
                      setOrder(nextOrder);
                      setPage(1);
                      loadBooks({ ord: nextOrder, pg: 1 });
                    }}
                  >
                    <MenuItem value="asc">Ascending</MenuItem>
                    <MenuItem value="desc">Descending</MenuItem>
                  </Select>
                </FormControl>
              </Grid>
            </Grid>

            <Grid container spacing={2}>
              {books.map((book) => (
                <Grid size={{ xs: 12, sm: 6, md: 4 }} key={book.id}>
                  <Card sx={{ height: '100%', display: 'flex', flexDirection: 'column' }}>
                    <CardContent sx={{ flexGrow: 1 }}>
                      <Typography variant="h6" gutterBottom>
                        {book.title}
                      </Typography>
                      <Typography variant="body2" color="text.secondary">
                        {book.author} ({book.publishedYear})
                      </Typography>
                      <Typography variant="caption" color="text.secondary" display="block" sx={{ mb: 1 }}>
                        {book.category} • ISBN: {book.isbn}
                      </Typography>
                      {book.description && (
                        <Typography variant="body2" sx={{ mt: 1 }}>
                          {book.description}
                        </Typography>
                      )}
                    </CardContent>
                    <CardActions sx={{ justifyContent: 'space-between', px: 2, pb: 2 }}>
                      <Chip
                        label={`${book.availableCopies}/${book.totalCopies} available`}
                        size="small"
                        color={book.availableCopies > 0 ? 'success' : 'error'}
                      />
                      {user && (
                        <Button
                          size="small"
                          variant="contained"
                          disabled={book.availableCopies < 1}
                          onClick={() => handleBorrow(book.id)}
                        >
                          Borrow
                        </Button>
                      )}
                    </CardActions>
                  </Card>
                </Grid>
              ))}
            </Grid>

            {books.length === 0 && (
              <Paper sx={{ p: 3, textAlign: 'center', mt: 2 }}>
                <Typography color="text.secondary">No books found.</Typography>
              </Paper>
            )}

            <Stack
              direction="row"
              spacing={2}
              justifyContent="center"
              alignItems="center"
              sx={{ mt: 3 }}
            >
              <Button
                variant="outlined"
                disabled={page <= 1}
                onClick={() => {
                  const nextPage = page - 1;
                  setPage(nextPage);
                  loadBooks({ pg: nextPage });
                }}
              >
                Previous
              </Button>
              <Typography variant="body2">
                Page {page} of {totalPages} ({totalBooks} books)
              </Typography>
              <Button
                variant="outlined"
                disabled={page >= totalPages}
                onClick={() => {
                  const nextPage = page + 1;
                  setPage(nextPage);
                  loadBooks({ pg: nextPage });
                }}
              >
                Next
              </Button>
            </Stack>
          </Box>
        )}

        {tab === 1 && user && (
          <Box>
            <Stack direction="row" spacing={2} alignItems="center" sx={{ mb: 2 }}>
              <Typography variant="h6">My Borrowed Books</Typography>
              <Chip
                label={`${activeLoanCount} / 3 active loans`}
                size="small"
                color={activeLoanCount >= 3 ? 'warning' : 'primary'}
              />
            </Stack>
            <TableContainer component={Paper}>
              <Table>
                <TableHead>
                  <TableRow>
                    <TableCell>Book</TableCell>
                    <TableCell>Borrowed</TableCell>
                    <TableCell>Due Date</TableCell>
                    <TableCell>Status</TableCell>
                    <TableCell>Fine</TableCell>
                    <TableCell>Action</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {myLoans.map((loan) => {
                    const isOverdue =
                      loan.status !== 'RETURNED' && new Date(loan.dueDate) < new Date();
                    return (
                      <TableRow key={loan.id}>
                        <TableCell>{loan.book.title}</TableCell>
                        <TableCell>{new Date(loan.borrowedAt).toLocaleDateString()}</TableCell>
                        <TableCell>{new Date(loan.dueDate).toLocaleDateString()}</TableCell>
                        <TableCell>
                          <Chip
                            label={
                              loan.status === 'RETURNED'
                                ? 'RETURNED'
                                : isOverdue
                                ? 'OVERDUE'
                                : loan.status
                            }
                            size="small"
                            color={
                              loan.status === 'RETURNED'
                                ? 'success'
                                : isOverdue
                                ? 'warning'
                                : 'primary'
                            }
                          />
                        </TableCell>
                        <TableCell>
                          {loan.fine > 0 ? `${loan.fine} BDT` : '—'}
                        </TableCell>
                        <TableCell>
                          {loan.status !== 'RETURNED' && (
                            <Button
                              size="small"
                              variant="outlined"
                              onClick={() => handleReturn(loan.id)}
                            >
                              Return
                            </Button>
                          )}
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </TableContainer>
          </Box>
        )}

        {tab === 2 && user?.role === 'admin' && (
          <Stack spacing={3}>
            <Paper sx={{ p: 3 }}>
              <Typography variant="h6" gutterBottom>
                Add New Book (Admin Only)
              </Typography>
              <Box component="form" onSubmit={handleAddBook}>
                <Grid container spacing={2}>
                  <Grid size={{ xs: 12, sm: 6 }}>
                    <TextField
                      label="Title"
                      value={newBook.title}
                      onChange={(e) => setNewBook({ ...newBook, title: e.target.value })}
                      required
                      fullWidth
                    />
                  </Grid>
                  <Grid size={{ xs: 12, sm: 6 }}>
                    <TextField
                      label="Author"
                      value={newBook.author}
                      onChange={(e) => setNewBook({ ...newBook, author: e.target.value })}
                      required
                      fullWidth
                    />
                  </Grid>
                  <Grid size={{ xs: 12, sm: 4 }}>
                    <TextField
                      label="ISBN (10 or 13 digits)"
                      value={newBook.isbn}
                      onChange={(e) => setNewBook({ ...newBook, isbn: e.target.value })}
                      required
                      fullWidth
                    />
                  </Grid>
                  <Grid size={{ xs: 12, sm: 4 }}>
                    <TextField
                      label="Category"
                      value={newBook.category}
                      onChange={(e) => setNewBook({ ...newBook, category: e.target.value })}
                      required
                      fullWidth
                    />
                  </Grid>
                  <Grid size={{ xs: 6, sm: 2 }}>
                    <TextField
                      label="Year"
                      type="number"
                      value={newBook.publishedYear}
                      onChange={(e) =>
                        setNewBook({ ...newBook, publishedYear: Number(e.target.value) })
                      }
                      required
                      fullWidth
                    />
                  </Grid>
                  <Grid size={{ xs: 6, sm: 2 }}>
                    <TextField
                      label="Copies"
                      type="number"
                      value={newBook.totalCopies}
                      onChange={(e) =>
                        setNewBook({ ...newBook, totalCopies: Number(e.target.value) })
                      }
                      required
                      fullWidth
                    />
                  </Grid>
                  <Grid size={{ xs: 12 }}>
                    <TextField
                      label="Description"
                      value={newBook.description}
                      onChange={(e) => setNewBook({ ...newBook, description: e.target.value })}
                      fullWidth
                    />
                  </Grid>
                  <Grid size={{ xs: 12 }}>
                    <Button type="submit" variant="contained">
                      Add Book
                    </Button>
                  </Grid>
                </Grid>
              </Box>
            </Paper>

            <TableContainer component={Paper}>
              <Table>
                <TableHead>
                  <TableRow>
                    <TableCell>Title</TableCell>
                    <TableCell>Author</TableCell>
                    <TableCell>Year</TableCell>
                    <TableCell>ISBN</TableCell>
                    <TableCell>Copies</TableCell>
                    <TableCell>Actions</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {books.map((book) => (
                    <TableRow key={book.id}>
                      <TableCell>{book.title}</TableCell>
                      <TableCell>{book.author}</TableCell>
                      <TableCell>{book.publishedYear}</TableCell>
                      <TableCell>{book.isbn}</TableCell>
                      <TableCell>
                        {book.availableCopies}/{book.totalCopies}
                      </TableCell>
                      <TableCell>
                        <Stack direction="row" spacing={1}>
                          <Button
                            size="small"
                            variant="outlined"
                            onClick={() => setEditingBook({ ...book })}
                          >
                            Edit
                          </Button>
                          <Button
                            size="small"
                            color="error"
                            variant="outlined"
                            onClick={() => handleDeleteBook(book.id)}
                          >
                            Delete
                          </Button>
                        </Stack>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </TableContainer>

            <Stack
              direction="row"
              spacing={2}
              justifyContent="center"
              alignItems="center"
            >
              <Button
                variant="outlined"
                disabled={page <= 1}
                onClick={() => {
                  const nextPage = page - 1;
                  setPage(nextPage);
                  loadBooks({ pg: nextPage });
                }}
              >
                Previous
              </Button>
              <Typography variant="body2">
                Page {page} of {totalPages} ({totalBooks} books)
              </Typography>
              <Button
                variant="outlined"
                disabled={page >= totalPages}
                onClick={() => {
                  const nextPage = page + 1;
                  setPage(nextPage);
                  loadBooks({ pg: nextPage });
                }}
              >
                Next
              </Button>
            </Stack>
          </Stack>
        )}
      </Container>

      <Dialog open={Boolean(editingBook)} onClose={() => setEditingBook(null)} fullWidth maxWidth="sm">
        <DialogTitle>Edit Book</DialogTitle>
        {editingBook && (
          <DialogContent>
            <Stack spacing={2} sx={{ mt: 1 }}>
              <TextField
                label="Title"
                value={editingBook.title}
                onChange={(e) => setEditingBook({ ...editingBook, title: e.target.value })}
                fullWidth
              />
              <TextField
                label="Author"
                value={editingBook.author}
                onChange={(e) => setEditingBook({ ...editingBook, author: e.target.value })}
                fullWidth
              />
              <TextField
                label="ISBN (10 or 13 digits)"
                value={editingBook.isbn}
                onChange={(e) => setEditingBook({ ...editingBook, isbn: e.target.value })}
                fullWidth
              />
              <TextField
                label="Category"
                value={editingBook.category}
                onChange={(e) => setEditingBook({ ...editingBook, category: e.target.value })}
                fullWidth
              />
              <TextField
                label="Published Year"
                type="number"
                value={editingBook.publishedYear}
                onChange={(e) =>
                  setEditingBook({ ...editingBook, publishedYear: Number(e.target.value) })
                }
                fullWidth
              />
              <TextField
                label="Total Copies"
                type="number"
                value={editingBook.totalCopies}
                onChange={(e) =>
                  setEditingBook({ ...editingBook, totalCopies: Number(e.target.value) })
                }
                fullWidth
              />
              <TextField
                label="Description"
                value={editingBook.description || ''}
                onChange={(e) => setEditingBook({ ...editingBook, description: e.target.value })}
                fullWidth
                multiline
                rows={2}
              />
            </Stack>
          </DialogContent>
        )}
        <DialogActions>
          <Button onClick={() => setEditingBook(null)}>Cancel</Button>
          <Button variant="contained" onClick={handleSaveEdit}>
            Save
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
}
