export interface Book {
  _id: string;
  title: string;
  author: string;
  genres?: string[];
  form?: string;
  description?: string;
  cover_url?: string | null;
  page_count?: number;
  length?: number;
  rating_avg?: number;
  rating_count?: number;
  reading_enabled?: boolean;
  last_page?: number;
  finished?: boolean;
}

export interface Genre {
  name: string;
  count: number;
}

export interface PageResult<T> {
  items: T[];
  total: number;
  page: number;
  pages: number;
}

export interface AuthUser {
  id: string;
  name: string;
  email: string;
  role: 'user' | 'admin';
  favorite_genres: string[];
}

export interface BookPage {
  page: number;
  total: number;
  text: string;
  guest_limit: number | null;
}

export interface BookChapter {
  number: number;
  title: string;
  start_page: number;
  end_page: number;
  page_count: number;
}

export interface BookChapterContent extends BookChapter {
  text: string;
  line_pages: number[];
  guest_limit: number | null;
  is_preview: boolean;
}

export interface ReaderHighlight {
  _id: string;
  start_offset: number;
  end_offset: number;
  quote: string;
}

export interface Review {
  _id: string;
  rating: number;
  comment: string;
  createdAt: string;
  is_hidden?: boolean;
  user?: { name: string; email?: string };
  user_id?: { name: string; email?: string } | string;
  book_id?: { title: string } | string;
}

export interface Progress {
  last_page: number;
  finished: boolean;
}

export interface ApiError extends Error {
  status: number;
  need_login?: boolean;
}
