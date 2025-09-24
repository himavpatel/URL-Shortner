import { ApolloClient, InMemoryCache, HttpLink, ApolloLink } from "@apollo/client";

const uri = import.meta.env.VITE_API_URL || "http://localhost:4000/graphql";

const httpLink = new HttpLink({ uri, credentials: "include" });

// Attach Authorization header if token exists
const authLink = new ApolloLink((operation, forward) => {
  const token = localStorage.getItem("token");
  operation.setContext(({ headers = {} }) => ({
    headers: {
      ...headers,
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
  }));
  return forward(operation);
});

export const client = new ApolloClient({
  link: authLink.concat(httpLink),
  cache: new InMemoryCache(),
});
