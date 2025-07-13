import { useRoutes } from "react-router-dom";
import routes from "./routes/routes.JSX";


export default function App() {
  const element = useRoutes(routes);
  return element;
}
