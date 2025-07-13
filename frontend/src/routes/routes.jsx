import MainLayout from "../layouts/MainLayout";
import HomePage from "../pages/HomePage";
import Scraping from "../pages/Scraping";
import Addscraper from "../pages/Addscraper";

const routes = [
  {
    path: "/",
    element: <MainLayout />,
    children: [
      { index: true, element: <HomePage /> },
      { path: "scraping", element: <Scraping /> },
      { path: "addscraper", element: <Addscraper /> },
    ],
  },
];

export default routes;
