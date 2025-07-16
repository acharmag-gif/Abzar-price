import MainLayout from "../layouts/MainLayout";
import HomePage from "../pages/HomePage";
import Scraping from "../pages/Scraping";

const routes = [
  {
    path: "/",
    element: <MainLayout />,
    children: [
      { index: true, element: <HomePage /> },
      { path: "scraping", element: <Scraping /> },
    ],
  },
];

export default routes;
