FROM caddy@sha256:4c6e91c6ed0e2fa03efd5b44747b625fec79bc9cd06ac5235a779726618e530d
COPY examples/mde/data/Caddyfile /etc/caddy/Caddyfile
COPY --chmod=755 examples/mde/data/ingress-entrypoint.sh /usr/local/bin/mde-ingress-entrypoint
ENTRYPOINT ["/usr/local/bin/mde-ingress-entrypoint"]
CMD ["caddy", "run", "--config", "/etc/caddy/Caddyfile", "--adapter", "caddyfile"]
