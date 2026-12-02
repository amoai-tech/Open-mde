FROM caddy@sha256:4c6e91c6ed0e2fa03efd5b44747b625fec79bc9cd06ac5235a779726618e530d
RUN addgroup -S -g 10001 mde && adduser -S -D -H -u 10001 -G mde mde \
    && chown -R 10001:10001 /data /config
COPY examples/mde/data/Caddyfile /etc/caddy/Caddyfile
COPY --chmod=755 examples/mde/data/ingress-entrypoint.sh /usr/local/bin/mde-ingress-entrypoint
USER 10001:10001
ENTRYPOINT ["/usr/local/bin/mde-ingress-entrypoint"]
CMD ["caddy", "run", "--config", "/etc/caddy/Caddyfile", "--adapter", "caddyfile"]
