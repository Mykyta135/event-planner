import Container from '@mui/material/Container';
import Typography from '@mui/material/Typography';

export default function HomePage() {
  return (
    <Container maxWidth="sm" sx={{ py: 12 }}>
      <Typography variant="h3" component="h1" gutterBottom>
        Event Planner
      </Typography>
      <Typography color="text.secondary">Plan your events on a calendar or as a list.</Typography>
    </Container>
  );
}
