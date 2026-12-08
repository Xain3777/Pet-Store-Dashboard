// Returns the public Supabase settings from Vercel environment variables.
// The anon key is designed to be public; access is enforced by Row Level Security.
module.exports = (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  res.status(200).json({
    url: process.env.SUPABASE_URL || '',
    key: process.env.SUPABASE_ANON_KEY || ''
  });
};
