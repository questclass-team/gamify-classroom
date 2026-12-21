using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace QuestClass.Core.Common.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class AddAuditEventsAndSystemMessage : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.CreateTable(
                name: "audit_events",
                schema: "core",
                columns: table => new
                {
                    id = table.Column<Guid>(type: "uuid", nullable: false),
                    at = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false),
                    type = table.Column<string>(type: "character varying(32)", maxLength: 32, nullable: false),
                    actor_id = table.Column<Guid>(type: "uuid", nullable: true),
                    target_type = table.Column<string>(type: "character varying(32)", maxLength: 32, nullable: true),
                    target_id = table.Column<string>(type: "character varying(64)", maxLength: 64, nullable: true),
                    target_label = table.Column<string>(type: "character varying(200)", maxLength: 200, nullable: true),
                    details = table.Column<string>(type: "jsonb", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("pk_audit_events", x => x.id);
                    table.CheckConstraint("ck_audit_events_actor", "(actor_id IS NULL) = (type = 'login_failed')");
                    table.CheckConstraint("ck_audit_events_details_object", "jsonb_typeof(details) = 'object'");
                    table.CheckConstraint("ck_audit_events_type", "type IN ('login_failed', 'accounts_imported', 'role_changed', 'group_archived', 'group_restored', 'account_deleted', 'account_restored', 'system_message_changed')");
                    table.ForeignKey(
                        name: "fk_audit_events_users_actor_id",
                        column: x => x.actor_id,
                        principalSchema: "core",
                        principalTable: "users",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateTable(
                name: "system_messages",
                schema: "core",
                columns: table => new
                {
                    id = table.Column<int>(type: "integer", nullable: false),
                    text = table.Column<string>(type: "character varying(300)", maxLength: 300, nullable: false),
                    level = table.Column<string>(type: "character varying(16)", maxLength: 16, nullable: false),
                    expires_at = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false),
                    updated_at = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false),
                    updated_by_id = table.Column<Guid>(type: "uuid", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("pk_system_messages", x => x.id);
                    table.CheckConstraint("ck_system_messages_level", "level IN ('info', 'warning')");
                    table.CheckConstraint("ck_system_messages_single_row", "id = 1");
                    table.CheckConstraint("ck_system_messages_text_not_blank", "btrim(text) <> ''");
                    table.ForeignKey(
                        name: "fk_system_messages_users_updated_by_id",
                        column: x => x.updated_by_id,
                        principalSchema: "core",
                        principalTable: "users",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateIndex(
                name: "ix_audit_events_actor_id_at",
                schema: "core",
                table: "audit_events",
                columns: new[] { "actor_id", "at" });

            migrationBuilder.CreateIndex(
                name: "ix_audit_events_at_id",
                schema: "core",
                table: "audit_events",
                columns: new[] { "at", "id" });

            migrationBuilder.CreateIndex(
                name: "ix_audit_events_type_at",
                schema: "core",
                table: "audit_events",
                columns: new[] { "type", "at" });

            migrationBuilder.CreateIndex(
                name: "ix_system_messages_updated_by_id",
                schema: "core",
                table: "system_messages",
                column: "updated_by_id");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "audit_events",
                schema: "core");

            migrationBuilder.DropTable(
                name: "system_messages",
                schema: "core");
        }
    }
}
