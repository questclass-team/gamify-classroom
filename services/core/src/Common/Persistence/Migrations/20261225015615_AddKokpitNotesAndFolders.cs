using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace QuestClass.Core.Common.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class AddKokpitNotesAndFolders : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.CreateTable(
                name: "group_folders",
                schema: "core",
                columns: table => new
                {
                    id = table.Column<Guid>(type: "uuid", nullable: false),
                    owner_id = table.Column<Guid>(type: "uuid", nullable: false),
                    name = table.Column<string>(type: "character varying(40)", maxLength: 40, nullable: false),
                    color = table.Column<string>(type: "character varying(16)", maxLength: 16, nullable: false),
                    created_at = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("pk_group_folders", x => x.id);
                    table.CheckConstraint("ck_group_folders_name_not_blank", "btrim(name) <> ''");
                    table.ForeignKey(
                        name: "fk_group_folders_users_owner_id",
                        column: x => x.owner_id,
                        principalSchema: "core",
                        principalTable: "users",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateTable(
                name: "notes",
                schema: "core",
                columns: table => new
                {
                    id = table.Column<Guid>(type: "uuid", nullable: false),
                    owner_id = table.Column<Guid>(type: "uuid", nullable: false),
                    text = table.Column<string>(type: "character varying(90)", maxLength: 90, nullable: false),
                    group_id = table.Column<Guid>(type: "uuid", nullable: true),
                    activity_id = table.Column<Guid>(type: "uuid", nullable: true),
                    date = table.Column<DateOnly>(type: "date", nullable: true),
                    time = table.Column<TimeOnly>(type: "time without time zone", nullable: true),
                    color = table.Column<string>(type: "character varying(16)", maxLength: 16, nullable: false),
                    done = table.Column<bool>(type: "boolean", nullable: false),
                    created_at = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false),
                    updated_at = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("pk_notes", x => x.id);
                    table.CheckConstraint("ck_notes_activity_needs_group", "activity_id IS NULL OR group_id IS NOT NULL");
                    table.CheckConstraint("ck_notes_text_not_blank", "btrim(text) <> ''");
                    table.CheckConstraint("ck_notes_time_needs_date", "time IS NULL OR date IS NOT NULL");
                    table.ForeignKey(
                        name: "fk_notes_course_activities_activity_id",
                        column: x => x.activity_id,
                        principalSchema: "core",
                        principalTable: "course_activities",
                        principalColumn: "id",
                        onDelete: ReferentialAction.SetNull);
                    table.ForeignKey(
                        name: "fk_notes_groups_group_id",
                        column: x => x.group_id,
                        principalSchema: "core",
                        principalTable: "groups",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "fk_notes_users_owner_id",
                        column: x => x.owner_id,
                        principalSchema: "core",
                        principalTable: "users",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateTable(
                name: "folder_groups",
                schema: "core",
                columns: table => new
                {
                    owner_id = table.Column<Guid>(type: "uuid", nullable: false),
                    group_id = table.Column<Guid>(type: "uuid", nullable: false),
                    folder_id = table.Column<Guid>(type: "uuid", nullable: false),
                    position = table.Column<int>(type: "integer", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("pk_folder_groups", x => new { x.owner_id, x.group_id });
                    table.ForeignKey(
                        name: "fk_folder_groups_group_folders_folder_id",
                        column: x => x.folder_id,
                        principalSchema: "core",
                        principalTable: "group_folders",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Cascade);
                    table.ForeignKey(
                        name: "fk_folder_groups_groups_group_id",
                        column: x => x.group_id,
                        principalSchema: "core",
                        principalTable: "groups",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "fk_folder_groups_users_owner_id",
                        column: x => x.owner_id,
                        principalSchema: "core",
                        principalTable: "users",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateIndex(
                name: "ix_folder_groups_folder_id",
                schema: "core",
                table: "folder_groups",
                column: "folder_id");

            migrationBuilder.CreateIndex(
                name: "ix_folder_groups_group_id",
                schema: "core",
                table: "folder_groups",
                column: "group_id");

            migrationBuilder.CreateIndex(
                name: "ix_group_folders_owner_id_created_at",
                schema: "core",
                table: "group_folders",
                columns: new[] { "owner_id", "created_at" });

            migrationBuilder.CreateIndex(
                name: "ix_notes_activity_id",
                schema: "core",
                table: "notes",
                column: "activity_id");

            migrationBuilder.CreateIndex(
                name: "ix_notes_group_id",
                schema: "core",
                table: "notes",
                column: "group_id");

            migrationBuilder.CreateIndex(
                name: "ix_notes_owner_id_created_at",
                schema: "core",
                table: "notes",
                columns: new[] { "owner_id", "created_at" });
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "folder_groups",
                schema: "core");

            migrationBuilder.DropTable(
                name: "notes",
                schema: "core");

            migrationBuilder.DropTable(
                name: "group_folders",
                schema: "core");
        }
    }
}
