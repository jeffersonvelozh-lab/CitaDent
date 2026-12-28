using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Infrastructure.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class AddClinicalTables : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.CreateTable(
                name: "clinical_notes",
                columns: table => new
                {
                    id = table.Column<Guid>(type: "uuid", nullable: false),
                    patient_id = table.Column<Guid>(type: "uuid", nullable: false),
                    dentist_id = table.Column<Guid>(type: "uuid", nullable: false),
                    text = table.Column<string>(type: "character varying(4000)", maxLength: 4000, nullable: false),
                    written_at = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false),
                    created_at = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false),
                    updated_at = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("pk_clinical_notes", x => x.id);
                    table.ForeignKey(
                        name: "fk_clinical_notes_dentists_dentist_id",
                        column: x => x.dentist_id,
                        principalTable: "dentists",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "fk_clinical_notes_patients_patient_id",
                        column: x => x.patient_id,
                        principalTable: "patients",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateTable(
                name: "medical_histories",
                columns: table => new
                {
                    id = table.Column<Guid>(type: "uuid", nullable: false),
                    patient_id = table.Column<Guid>(type: "uuid", nullable: false),
                    blood_type = table.Column<short>(type: "smallint", nullable: true),
                    allergies = table.Column<string>(type: "character varying(1000)", maxLength: 1000, nullable: true),
                    medical_conditions = table.Column<string>(type: "character varying(1000)", maxLength: 1000, nullable: true),
                    current_medications = table.Column<string>(type: "character varying(1000)", maxLength: 1000, nullable: true),
                    observations = table.Column<string>(type: "character varying(1000)", maxLength: 1000, nullable: true),
                    created_at = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false),
                    updated_at = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("pk_medical_histories", x => x.id);
                    table.CheckConstraint("ck_medical_histories_blood_type", "blood_type between 1 and 8");
                    table.ForeignKey(
                        name: "fk_medical_histories_patients_patient_id",
                        column: x => x.patient_id,
                        principalTable: "patients",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateTable(
                name: "odontogram_entries",
                columns: table => new
                {
                    id = table.Column<Guid>(type: "uuid", nullable: false),
                    patient_id = table.Column<Guid>(type: "uuid", nullable: false),
                    dentist_id = table.Column<Guid>(type: "uuid", nullable: false),
                    tooth_number = table.Column<short>(type: "smallint", nullable: false),
                    surface = table.Column<short>(type: "smallint", nullable: true),
                    condition = table.Column<short>(type: "smallint", nullable: false),
                    recorded_at = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false),
                    created_at = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false),
                    updated_at = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("pk_odontogram_entries", x => x.id);
                    table.CheckConstraint("ck_odontogram_entries_condition", "(surface is not null and condition between 1 and 5) or (surface is null and condition between 6 and 9)");
                    table.CheckConstraint("ck_odontogram_entries_surface", "surface between 1 and 5");
                    table.CheckConstraint("ck_odontogram_entries_tooth_number", "(tooth_number / 10 between 1 and 4 and tooth_number % 10 between 1 and 8) or (tooth_number / 10 between 5 and 8 and tooth_number % 10 between 1 and 5)");
                    table.ForeignKey(
                        name: "fk_odontogram_entries_dentists_dentist_id",
                        column: x => x.dentist_id,
                        principalTable: "dentists",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "fk_odontogram_entries_patients_patient_id",
                        column: x => x.patient_id,
                        principalTable: "patients",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateIndex(
                name: "ix_clinical_notes_dentist_id",
                table: "clinical_notes",
                column: "dentist_id");

            migrationBuilder.CreateIndex(
                name: "ix_clinical_notes_patient_id_written_at",
                table: "clinical_notes",
                columns: new[] { "patient_id", "written_at" });

            migrationBuilder.CreateIndex(
                name: "ix_medical_histories_patient_id",
                table: "medical_histories",
                column: "patient_id",
                unique: true);

            migrationBuilder.CreateIndex(
                name: "ix_odontogram_entries_dentist_id",
                table: "odontogram_entries",
                column: "dentist_id");

            migrationBuilder.CreateIndex(
                name: "ix_odontogram_entries_patient_id_recorded_at",
                table: "odontogram_entries",
                columns: new[] { "patient_id", "recorded_at" });
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "clinical_notes");

            migrationBuilder.DropTable(
                name: "medical_histories");

            migrationBuilder.DropTable(
                name: "odontogram_entries");
        }
    }
}
